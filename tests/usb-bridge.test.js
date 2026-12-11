const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  parseAdbDevicesOutput,
  parseBatteryAndMem,
  UsbBridgeManager
} = require('../usb-bridge.js');

const ROOT = path.resolve(__dirname, '..');

test('parseAdbDevicesOutput parses connected and unauthorized USB Android phones', () => {
  const sample = [
    'List of devices attached',
    'R58M123456A            device product:a51nsxx model:SM_A515F device:a51 transport_id:1',
    'emulator-5554          unauthorized transport_id:2'
  ].join('\n');

  const devs = parseAdbDevicesOutput(sample);
  assert.equal(devs.length, 2);
  assert.equal(devs[0].serial, 'R58M123456A');
  assert.equal(devs[0].authorized, true);
  assert.equal(devs[0].model, 'SM A515F');
  assert.equal(devs[1].authorized, false);
});

test('parseBatteryAndMem extracts battery percentage and GB RAM accurately', () => {
  const bat = 'Current Battery Service state:\n  level: 84\n  scale: 100';
  const mem = 'MemTotal:        4194304 kB\nMemFree:         1048576 kB\nMemAvailable:    2097152 kB';
  const stats = parseBatteryAndMem(bat, mem);
  assert.equal(stats.batteryPct, 84);
  assert.equal(stats.ramTotalGb, 4);
  assert.equal(stats.ramAvailGb, 2);
});

test('UsbBridgeManager creates ADB forward/reverse tunnels for AI and Monitor roles', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-usb-'));
  const adbCalls = [];
  let workerCfg = null;
  let companionStarted = false;

  const fakeExecFile = (_bin, args, _opts, cb) => {
    adbCalls.push(args.join(' '));
    const joined = args.join(' ');
    if (joined === 'version') return cb(null, 'Android Debug Bridge version 1.0.41', '');
    if (joined === 'devices -l') {
      return cb(null, 'List of devices attached\nPHONE1 device model:Moto_G8\nPHONE2 device model:Galaxy_A12\n', '');
    }
    if (joined.includes('dumpsys battery')) return cb(null, '  level: 92\n', '');
    if (joined.includes('/proc/meminfo')) return cb(null, 'MemTotal: 4194304 kB\nMemAvailable: 2621440 kB\n', '');
    if (joined.includes('pm list packages')) return cb(null, 'package:com.ratel.node\n', '');
    return cb(null, 'Success', '');
  };

  const fakeWorker = {
    updateConfig: (patch) => { workerCfg = patch; },
    startCompanionServer: async () => {
      companionStarted = true;
      return { running: true, pin: '123456', url: 'http://127.0.0.1:4791/?pin=123456' };
    }
  };

  try {
    const mgr = new UsbBridgeManager({
      rootDir: ROOT,
      dataDir: tmpDir,
      getLanWorker: () => fakeWorker,
      execFileImpl: fakeExecFile
    });

    const aiRes = await mgr.bindDeviceRole('PHONE1', 'ai');
    assert.equal(aiRes.ok, true);
    assert.equal(aiRes.usbEndpoint, 'http://127.0.0.1:18080');
    assert.equal(workerCfg.url, 'http://127.0.0.1:18080');
    assert.ok(adbCalls.some((c) => c.includes('-s PHONE1 forward tcp:18080 tcp:8080')));

    const monRes = await mgr.bindDeviceRole('PHONE2', 'monitor');
    assert.equal(monRes.ok, true);
    assert.equal(companionStarted, true);
    assert.match(monRes.usbMonitorUrl, /127\.0\.0\.1:4791\/\?pin=123456/);
    assert.ok(adbCalls.some((c) => c.includes('-s PHONE2 reverse tcp:4791 tcp:4791')));
    assert.ok(adbCalls.some((c) => c.includes('com.ratel.node/.MainActivity --es mode monitor')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Integration: Ratel Node Android project and IPC channels exist', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'android-node', 'app', 'src', 'main', 'java', 'com', 'ratel', 'node', 'MainActivity.java')));
  const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preloadJs = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  assert.match(mainJs, /ipcMain\.handle\('usb-bridge:list-devices'/);
  assert.match(mainJs, /ipcMain\.handle\('usb-bridge:install-apk'/);
  assert.match(preloadJs, /usbBridgeBindRole:/);
  assert.match(html, /id="ctx-usb-scan-btn"/);
});
