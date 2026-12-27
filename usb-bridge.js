'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const AI_PC_PORT = 18080;
const AI_PHONE_PORT = 8080;
const MONITOR_PORT = 4791;
const NODE_PACKAGE = 'com.ratel.node';
const NODE_ACTIVITY = 'com.ratel.node/.MainActivity';

function findAdbBinary(rootDir = '') {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const candidates = [];
  if (rootDir) {
    candidates.push(path.join(rootDir, 'vendor', 'platform-tools', exe));
  }
  candidates.push(path.join(__dirname, 'vendor', 'platform-tools', exe));
  const envSdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '';
  if (envSdk) {
    candidates.push(path.join(envSdk, 'platform-tools', exe));
  }
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  candidates.push(
    path.join(localAppData, 'Android', 'Sdk', 'platform-tools', exe),
    path.join(os.homedir(), 'Android', 'Sdk', 'platform-tools', 'adb')
  );

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return exe;
}

function findNodeApk(rootDir) {
  const candidates = [
    path.join(rootDir, 'android-node', 'ratel-node.apk'),
    path.join(rootDir, 'android-node', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
    path.join(rootDir, 'android-node', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function parseAdbDevicesOutput(stdout) {
  const lines = String(stdout || '').split(/\r?\n/);
  const devices = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('List of devices') || line.startsWith('*')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const serial = parts[0];
    const state = parts[1];
    const meta = {};
    for (const tok of parts.slice(2)) {
      const idx = tok.indexOf(':');
      if (idx > 0) meta[tok.slice(0, idx)] = tok.slice(idx + 1);
    }
    devices.push({
      serial,
      state,
      authorized: state === 'device',
      model: (meta.model || meta.device || serial).replace(/_/g, ' '),
      product: meta.product || '',
      batteryPct: null,
      ramTotalGb: null,
      ramAvailGb: null,
      appInstalled: false
    });
  }
  return devices;
}

function parseBatteryAndMem(batteryOut, memOut) {
  let batteryPct = null;
  const bMatch = String(batteryOut || '').match(/level:\s*(\d+)/i);
  if (bMatch) batteryPct = Math.min(100, Math.max(0, Number(bMatch[1])));

  let ramTotalGb = null;
  let ramAvailGb = null;
  const totMatch = String(memOut || '').match(/MemTotal:\s*(\d+)\s*kB/i);
  const availMatch = String(memOut || '').match(/MemAvailable:\s*(\d+)\s*kB/i);
  if (totMatch) ramTotalGb = Number((Number(totMatch[1]) / (1024 * 1024)).toFixed(1));
  if (availMatch) ramAvailGb = Number((Number(availMatch[1]) / (1024 * 1024)).toFixed(1));

  return { batteryPct, ramTotalGb, ramAvailGb };
}

class UsbBridgeManager {
  constructor({ rootDir, dataDir, getLanWorker = null, execFileImpl = execFile } = {}) {
    this.rootDir = rootDir || process.cwd();
    this.dataDir = dataDir || this.rootDir;
    this.configPath = path.join(this.dataDir, 'usb-bridge.json');
    this.getLanWorker = typeof getLanWorker === 'function' ? getLanWorker : () => null;
    this.execFileImpl = execFileImpl;
    this.adbPath = findAdbBinary(this.rootDir);
    this.assignments = this._loadAssignments(); // { aiSerial, monitorSerial }
  }

  _loadAssignments() {
    try {
      if (fs.existsSync(this.configPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        return {
          aiSerial: parsed.aiSerial || '',
          monitorSerial: parsed.monitorSerial || ''
        };
      }
    } catch (_) {}
    return { aiSerial: '', monitorSerial: '' };
  }

  _saveAssignments() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(this.assignments, null, 2), 'utf8');
  }

  runAdb(args, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      this.execFileImpl(
        this.adbPath,
        args,
        { timeout: timeoutMs, windowsHide: true },
        (err, stdout, stderr) => {
          if (err) {
            const msg = String(stderr || err.message || 'Erro ao executar ADB').trim();
            reject(new Error(msg));
            return;
          }
          resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
        }
      );
    });
  }

  async checkAdb() {
    if (!this.adbPath || (path.isAbsolute(this.adbPath) && !fs.existsSync(this.adbPath)) || !path.isAbsolute(this.adbPath)) {
      const detected = findAdbBinary(this.rootDir);
      if (detected) this.adbPath = detected;
    }
    try {
      const { stdout } = await this.runAdb(['version'], 5000);
      const ver = stdout.split(/\r?\n/)[0] || 'ADB disponível';
      return { available: true, adbPath: this.adbPath, version: ver.trim() };
    } catch (err) {
      return { available: false, adbPath: this.adbPath, version: '', error: err.message };
    }
  }

  async listDevices() {
    const adbInfo = await this.checkAdb();
    const apkPath = findNodeApk(this.rootDir);
    if (!adbInfo.available) {
      return {
        adbAvailable: false,
        adbError: adbInfo.error || 'ADB não encontrado',
        apkAvailable: Boolean(apkPath),
        apkPath,
        assignments: { ...this.assignments },
        devices: []
      };
    }

    const { stdout } = await this.runAdb(['devices', '-l'], 8000);
    const devices = parseAdbDevicesOutput(stdout);

    for (const dev of devices) {
      if (dev.serial === this.assignments.aiSerial) dev.assignedRole = 'ai';
      else if (dev.serial === this.assignments.monitorSerial) dev.assignedRole = 'monitor';
      else dev.assignedRole = null;

      if (!dev.authorized) continue;
      try {
        const [bat, mem, pkg] = await Promise.all([
          this.runAdb(['-s', dev.serial, 'shell', 'dumpsys', 'battery'], 4000).catch(() => ({ stdout: '' })),
          this.runAdb(['-s', dev.serial, 'shell', 'head', '-n', '5', '/proc/meminfo'], 4000).catch(() => ({ stdout: '' })),
          this.runAdb(['-s', dev.serial, 'shell', 'pm', 'list', 'packages', NODE_PACKAGE], 4000).catch(() => ({ stdout: '' }))
        ]);
        const stats = parseBatteryAndMem(bat.stdout, mem.stdout);
        dev.batteryPct = stats.batteryPct;
        dev.ramTotalGb = stats.ramTotalGb;
        dev.ramAvailGb = stats.ramAvailGb;
        dev.appInstalled = pkg.stdout.includes(NODE_PACKAGE);
      } catch (_) {}
    }

    return {
      adbAvailable: true,
      adbVersion: adbInfo.version,
      apkAvailable: Boolean(apkPath),
      apkPath,
      assignments: { ...this.assignments },
      devices
    };
  }

  async installNodeApk(serial) {
    if (!serial) throw new Error('Selecione um celular conectado via USB.');
    const apkPath = findNodeApk(this.rootDir);
    if (!apkPath) throw new Error('APK do Ratel Node ainda não encontrado em android-node/.');
    const { stdout, stderr } = await this.runAdb(['-s', serial, 'install', '-r', apkPath], 60000);
    const combined = `${stdout}\n${stderr}`.trim();
    if (!/Success/i.test(combined)) {
      throw new Error(combined || 'Falha ao instalar APK no celular.');
    }
    return { ok: true, serial, apkPath, output: combined };
  }

  async bindDeviceRole(serial, role) {
    if (!serial) throw new Error('Serial do dispositivo inválido.');
    const cleanRole = role === 'ai' || role === 'monitor' ? role : 'none';
    const worker = this.getLanWorker();

    if (cleanRole === 'none') {
      if (this.assignments.aiSerial === serial) this.assignments.aiSerial = '';
      if (this.assignments.monitorSerial === serial) this.assignments.monitorSerial = '';
      this._saveAssignments();
      await this.runAdb(['-s', serial, 'forward', '--remove-all'], 5000).catch(() => {});
      await this.runAdb(['-s', serial, 'reverse', '--remove-all'], 5000).catch(() => {});
      return { ok: true, serial, role: 'none', state: await this.listDevices() };
    }

    if (cleanRole === 'ai') {
      this.assignments.aiSerial = serial;
      if (this.assignments.monitorSerial === serial) this.assignments.monitorSerial = '';
      this._saveAssignments();

      // Túnel USB: PC 127.0.0.1:18080 -> Celular 127.0.0.1:8080 (latência <1ms, sem Wi-Fi/IP)
      await this.runAdb(['-s', serial, 'forward', `tcp:${AI_PC_PORT}`, `tcp:${AI_PHONE_PORT}`], 6000);

      let monitorUrl = '';
      if (worker) {
        worker.updateConfig({ enabled: true, url: `http://127.0.0.1:${AI_PC_PORT}` });
        const comp = await worker.startCompanionServer(MONITOR_PORT).catch(() => null);
        if (comp && comp.running && comp.pin) {
          await this.runAdb(['-s', serial, 'reverse', `tcp:${MONITOR_PORT}`, `tcp:${MONITOR_PORT}`], 6000).catch(() => {});
          monitorUrl = `http://127.0.0.1:${MONITOR_PORT}/?pin=${comp.pin}`;
        }
      }

      // Abre o app Ratel Node no modo IA Auxiliar se estiver instalado
      await this.launchNodeApp(serial, { mode: 'ai', url: monitorUrl }).catch(() => {});

      return {
        ok: true,
        serial,
        role: 'ai',
        usbEndpoint: `http://127.0.0.1:${AI_PC_PORT}`,
        state: await this.listDevices()
      };
    }

    // role === 'monitor'
    this.assignments.monitorSerial = serial;
    if (this.assignments.aiSerial === serial) this.assignments.aiSerial = '';
    this._saveAssignments();

    let usbMonitorUrl = `http://127.0.0.1:${MONITOR_PORT}`;
    if (worker) {
      const comp = await worker.startCompanionServer(MONITOR_PORT);
      if (comp && comp.pin) {
        usbMonitorUrl = `http://127.0.0.1:${MONITOR_PORT}/?pin=${comp.pin}`;
      }
    }

    // Túnel USB reverso: Celular 127.0.0.1:4791 -> PC 127.0.0.1:4791
    await this.runAdb(['-s', serial, 'reverse', `tcp:${MONITOR_PORT}`, `tcp:${MONITOR_PORT}`], 6000);

    // Tenta abrir no app Ratel Node; se não instalado ainda, abre direto no navegador do celular via USB!
    const launchedApp = await this.launchNodeApp(serial, { mode: 'monitor', url: usbMonitorUrl }).catch(() => false);
    if (!launchedApp) {
      await this.runAdb(
        ['-s', serial, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', usbMonitorUrl],
        6000
      ).catch(() => {});
    }

    return {
      ok: true,
      serial,
      role: 'monitor',
      usbMonitorUrl,
      state: await this.listDevices()
    };
  }

  async launchNodeApp(serial, { mode = 'monitor', url = '' } = {}) {
    const args = ['-s', serial, 'shell', 'am', 'start', '-n', NODE_ACTIVITY, '--es', 'mode', mode];
    if (url) args.push('--es', 'url', url);
    const { stdout, stderr } = await this.runAdb(args, 6000);
    if (/Error|does not exist/i.test(`${stdout}\n${stderr}`)) return false;
    return true;
  }
}

module.exports = {
  AI_PC_PORT,
  AI_PHONE_PORT,
  MONITOR_PORT,
  NODE_PACKAGE,
  findAdbBinary,
  findNodeApk,
  parseAdbDevicesOutput,
  parseBatteryAndMem,
  UsbBridgeManager
};
