'use strict';

/**
 * Ratel — Controlador Nativo de Hardware, Mídia, Apps e Telemetria (Windows)
 *
 * Zero dependências Python/nircmd/pycaw:
 * - Volume exato (0–100%, mutar/desmutar, ±10%) via CoreAudio COM nativo do Windows
 * - Brilho da tela (0–100%, ±10%) via WMI WmiMonitorBrightnessMethods
 * - Mídia / Spotify (Play/Pause, Próxima, Anterior) via Win32 keybd_event (VK_MEDIA_*)
 * - Apps/Sites seguros por allowlist + Perfis/Modos (dev, foco, gamer)
 * - Telemetria de CPU, RAM, Disco, GPU (nvidia-smi) e Bateria
 */

const os = require('node:os');
const { execFile, spawn } = require('node:child_process');

const APP_ALLOWLIST = Object.freeze({
  vscode: { label: 'VS Code', type: 'cmd', cmd: 'code' },
  terminal: { label: 'Terminal', type: 'exe', cmd: 'wt.exe', fallback: 'powershell.exe' },
  explorer: { label: 'Explorador de Arquivos', type: 'exe', cmd: 'explorer.exe' },
  calc: { label: 'Calculadora', type: 'exe', cmd: 'calc.exe' },
  notepad: { label: 'Bloco de Notas', type: 'exe', cmd: 'notepad.exe' },
  spotify: { label: 'Spotify', type: 'uri', uri: 'spotify:' },
  youtube: { label: 'YouTube', type: 'url', url: 'https://www.youtube.com' },
  gmail: { label: 'Gmail', type: 'url', url: 'https://mail.google.com' },
  github: { label: 'GitHub', type: 'url', url: 'https://github.com' },
  chrome: { label: 'Chrome', type: 'cmd', cmd: 'start "" chrome' },
  edge: { label: 'Edge', type: 'cmd', cmd: 'start "" msedge' },
  browser: { label: 'Navegador', type: 'url', url: 'https://www.google.com' }
});

const ENV_MODES = Object.freeze({
  dev: { label: 'Modo Dev', apps: ['vscode', 'terminal', 'browser'] },
  foco: { label: 'Modo Foco', apps: ['vscode'] },
  gamer: { label: 'Modo Gamer', apps: ['spotify'] }
});

const MEDIA_VK = Object.freeze({
  play_pause: 0xb3,
  pause: 0xb3,
  play: 0xb3,
  next: 0xb0,
  previous: 0xb1,
  stop: 0xb2
});

function runPowerShell(script, timeoutMs = 8000, execFileImpl = execFile) {
  return new Promise((resolve) => {
    const encoded = Buffer.from(String(script || ''), 'utf16le').toString('base64');
    execFileImpl(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          stdout: String(stdout || '').trim(),
          stderr: String(stderr || (err && err.message) || '').trim()
        });
      }
    );
  });
}

function buildCoreAudioVolumeScript(command, value) {
  const safeCmd = ['up', 'down', 'mute', 'unmute', 'set', 'get'].includes(command) ? command : 'get';
  const safeVal = Math.max(0, Math.min(100, Number(value) || 0));
  return `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int RegisterControlChangeNotify(IntPtr pNotify);
  int UnregisterControlChangeNotify(IntPtr pNotify);
  int GetChannelCount(out uint pnChannelCount);
  int SetMasterVolumeLevel(float fLevelDB, Guid pguidEventContext);
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int GetMasterVolumeLevel(out float pfLevelDB);
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int SetChannelVolumeLevel(uint nChannel, float fLevelDB, Guid pguidEventContext);
  int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, Guid pguidEventContext);
  int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
  int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
  int GetMute(out bool pbMute);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid id, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object interfacePointer);
}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumeratorComObject { }

public static class RatelAudio {
  private static IAudioEndpointVolume GetEndpoint() {
    var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
    IMMDevice dev;
    enumerator.GetDefaultAudioEndpoint(0, 1, out dev);
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    object o;
    dev.Activate(ref iid, 23, IntPtr.Zero, out o);
    return (IAudioEndpointVolume)o;
  }

  public static string Execute(string cmd, int val) {
    var ep = GetEndpoint();
    float cur = 0f;
    ep.GetMasterVolumeLevelScalar(out cur);
    bool muted = false;
    ep.GetMute(out muted);

    if (cmd == "up") {
      cur = Math.Min(1.0f, cur + 0.10f);
      ep.SetMute(false, Guid.Empty);
      ep.SetMasterVolumeLevelScalar(cur, Guid.Empty);
      muted = false;
    } else if (cmd == "down") {
      cur = Math.Max(0.0f, cur - 0.10f);
      ep.SetMasterVolumeLevelScalar(cur, Guid.Empty);
    } else if (cmd == "set") {
      cur = Math.Max(0.0f, Math.Min(1.0f, val / 100.0f));
      ep.SetMute(false, Guid.Empty);
      ep.SetMasterVolumeLevelScalar(cur, Guid.Empty);
      muted = false;
    } else if (cmd == "mute") {
      ep.SetMute(true, Guid.Empty);
      muted = true;
    } else if (cmd == "unmute") {
      ep.SetMute(false, Guid.Empty);
      muted = false;
    }
    int pct = (int)Math.Round(cur * 100.0f);
    return pct + "|" + (muted ? "1" : "0");
  }
}
"@
[RatelAudio]::Execute('${safeCmd}', ${safeVal})
`;
}

async function controlVolume(command = 'get', value = 50, { execFileImpl = execFile } = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Controle de volume nativo disponível apenas no Windows.' };
  }
  const res = await runPowerShell(buildCoreAudioVolumeScript(command, value), 9000, execFileImpl);
  if (res.ok && /^\d+\|[01]$/.test(res.stdout)) {
    const [pctStr, muteStr] = res.stdout.split('|');
    const pct = Number(pctStr);
    const muted = muteStr === '1';
    if (command === 'mute') {
      return { ok: true, volume: pct, muted: true, message: '🔇 Áudio mutado.', spoken: 'Áudio mutado.' };
    }
    if (command === 'unmute') {
      return { ok: true, volume: pct, muted: false, message: `🔊 Áudio desmutado (${pct}%).`, spoken: `Áudio desmutado em ${pct} por cento.` };
    }
    return {
      ok: true,
      volume: pct,
      muted,
      message: `🔊 Volume ajustado para **${pct}%**.`,
      spoken: `Volume ajustado para ${pct} por cento.`
    };
  }
  return {
    ok: false,
    message: `Não consegui ajustar o volume (${res.stderr || 'dispositivo de áudio indisponível'}).`,
    spoken: 'Não consegui ajustar o volume no momento.'
  };
}

async function controlBrightness(command = 'up', value = 60, { execFileImpl = execFile } = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Controle de brilho nativo disponível apenas no Windows.' };
  }
  const safeCmd = ['up', 'down', 'set'].includes(command) ? command : 'up';
  const safeVal = Math.max(5, Math.min(100, Number(value) || 60));
  const script = `
$ErrorActionPreference = 'Stop'
$curObj = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness | Select-Object -First 1
$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1
if (-not $curObj -or -not $m) { throw 'Monitor sem controle de brilho WMI.' }
$cur = [int]$curObj.CurrentBrightness
if ('${safeCmd}' -eq 'up') { $target = [Math]::Min(100, $cur + 10) }
elseif ('${safeCmd}' -eq 'down') { $target = [Math]::Max(5, $cur - 10) }
else { $target = ${safeVal} }
Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Brightness = [byte]$target; Timeout = [uint32]1 } | Out-Null
Write-Output $target
`;
  const res = await runPowerShell(script, 7000, execFileImpl);
  if (res.ok && /^\d+$/.test(res.stdout)) {
    const pct = Number(res.stdout);
    return {
      ok: true,
      brightness: pct,
      message: `🔆 Brilho da tela ajustado para **${pct}%**.`,
      spoken: `Brilho ajustado para ${pct} por cento.`
    };
  }
  return {
    ok: false,
    message: 'Não foi possível ajustar o brilho (monitores externos sem suporte WMI não aceitam controle por software).',
    spoken: 'Não consegui alterar o brilho desta tela.'
  };
}

async function controlMedia(command = 'play_pause', { execFileImpl = execFile } = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Controle de mídia nativo disponível apenas no Windows.' };
  }
  const vk = MEDIA_VK[command] || MEDIA_VK.play_pause;
  const script = `
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public static class RatelMediaKey {
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, System.UIntPtr dwExtraInfo);
  public static void Tap(byte vk) {
    keybd_event(vk, 0, 0, System.UIntPtr.Zero);
    keybd_event(vk, 0, 2, System.UIntPtr.Zero);
  }
}
"@
[RatelMediaKey]::Tap(${vk})
Write-Output 'OK'
`;
  const res = await runPowerShell(script, 6000, execFileImpl);
  const labels = {
    next: ['⏭️ Próxima música.', 'Próxima música.'],
    previous: ['⏮️ Música anterior.', 'Música anterior.'],
    pause: ['⏸️ Mídia pausada.', 'Mídia pausada.'],
    play_pause: ['⏯️ Reprodução alternada (Play/Pause).', 'Pronto.']
  };
  const [msg, spoken] = labels[command] || labels.play_pause;
  if (res.ok) return { ok: true, message: msg, spoken };
  return { ok: false, message: 'Não consegui enviar o comando de mídia.', spoken: 'Não consegui controlar a mídia.' };
}

async function openAllowedApp(appKey, { openExternal = null, spawnImpl = spawn } = {}) {
  const spec = APP_ALLOWLIST[String(appKey || '').toLowerCase()];
  if (!spec) {
    return {
      ok: false,
      message: `Aplicativo não reconhecido na lista rápida. Disponíveis: ${Object.keys(APP_ALLOWLIST).join(', ')}.`,
      spoken: 'Não encontrei esse aplicativo na lista rápida.'
    };
  }

  try {
    if (spec.type === 'url' || spec.type === 'uri') {
      const target = spec.url || spec.uri;
      if (typeof openExternal === 'function') {
        await openExternal(target);
      } else {
        const child = spawnImpl('cmd.exe', ['/d', '/s', '/c', `start "" "${target}"`], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true
        });
        child.unref?.();
      }
      return { ok: true, app: appKey, message: `🚀 Abrindo **${spec.label}**.`, spoken: `Abrindo ${spec.label}.` };
    }

    if (spec.type === 'exe') {
      const child = spawnImpl(spec.cmd, [], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      child.on?.('error', () => {
        if (spec.fallback) {
          const fb = spawnImpl(spec.fallback, [], { detached: true, stdio: 'ignore', windowsHide: true });
          fb.unref?.();
        }
      });
      child.unref?.();
      return { ok: true, app: appKey, message: `🚀 Abrindo **${spec.label}**.`, spoken: `Abrindo ${spec.label}.` };
    }

    const child = spawnImpl('cmd.exe', ['/d', '/s', '/c', spec.cmd], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    child.unref?.();
    return { ok: true, app: appKey, message: `🚀 Abrindo **${spec.label}**.`, spoken: `Abrindo ${spec.label}.` };
  } catch (err) {
    return {
      ok: false,
      message: `Não foi possível abrir ${spec.label}: ${err.message}`,
      spoken: `Não consegui abrir ${spec.label}.`
    };
  }
}

async function openEnvironmentMode(modeName, opts = {}) {
  const key = String(modeName || '').toLowerCase();
  const mode = ENV_MODES[key];
  if (!mode) {
    return {
      ok: false,
      message: `Modo desconhecido. Modos disponíveis: ${Object.keys(ENV_MODES).join(', ')}.`,
      spoken: 'Modo não encontrado.'
    };
  }
  const opened = [];
  for (const appKey of mode.apps) {
    const r = await openAllowedApp(appKey, opts);
    if (r.ok) opened.push(APP_ALLOWLIST[appKey]?.label || appKey);
  }
  return {
    ok: opened.length > 0,
    mode: key,
    opened,
    message: `⚡ **${mode.label}** ativado: ${opened.join(', ')}.`,
    spoken: `${mode.label} ativado.`
  };
}

async function openWebSearch(query, { openExternal = null, spawnImpl = spawn } = {}) {
  const clean = String(query || '').trim();
  if (!clean) {
    return { ok: false, message: 'Informe o termo que deseja pesquisar.', spoken: 'O que você quer pesquisar?' };
  }
  const url = `https://www.google.com/search?q=${encodeURIComponent(clean)}`;
  try {
    if (typeof openExternal === 'function') {
      await openExternal(url);
    } else {
      const child = spawnImpl('cmd.exe', ['/d', '/s', '/c', `start "" "${url}"`], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      child.unref?.();
    }
    return {
      ok: true,
      url,
      message: `🔎 Pesquisando **"${clean}"** no navegador.`,
      spoken: `Pesquisando ${clean} no navegador.`
    };
  } catch (err) {
    return { ok: false, message: `Erro ao abrir busca: ${err.message}`, spoken: 'Erro ao abrir o navegador.' };
  }
}

async function getHardwareTelemetry({ execFileImpl = execFile } = {}) {
  const totalRamGb = os.totalmem() / (1024 ** 3);
  const freeRamGb = os.freemem() / (1024 ** 3);
  const usedRamGb = Math.max(0, totalRamGb - freeRamGb);
  const ramPct = totalRamGb > 0 ? Math.round((usedRamGb / totalRamGb) * 100) : 0;

  const data = {
    cpuPct: null,
    ramPct,
    ramUsedGb: Number(usedRamGb.toFixed(1)),
    ramTotalGb: Number(totalRamGb.toFixed(1)),
    ramFreeGb: Number(freeRamGb.toFixed(1)),
    diskPct: null,
    gpu: null,
    battery: null
  };

  if (process.platform === 'win32') {
    const psTelemetry = runPowerShell(
      `
$cpu = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
$disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'" | Select-Object -First 1
$diskPct = if ($disk -and $disk.Size -gt 0) { [math]::Round((($disk.Size - $disk.FreeSpace) / $disk.Size) * 100) } else { -1 }
$bat = Get-CimInstance Win32_Battery | Select-Object -First 1
$batPct = if ($bat) { [int]$bat.EstimatedChargeRemaining } else { -1 }
$batPlug = if ($bat) { [int]$bat.BatteryStatus } else { 0 }
Write-Output ("{0}|{1}|{2}|{3}" -f ([int]$cpu), $diskPct, $batPct, $batPlug)
`,
      4500,
      execFileImpl
    );

    const gpuQuery = new Promise((resolve) => {
      execFileImpl(
        'nvidia-smi',
        ['--query-gpu=name,memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'],
        { timeout: 2500, windowsHide: true },
        (err, stdout) => {
          if (err || !stdout) return resolve(null);
          const line = String(stdout).trim().split(/\r?\n/)[0] || '';
          const parts = line.split(',').map((s) => s.trim());
          if (parts.length < 3) return resolve(null);
          resolve({
            name: parts[0],
            vramUsedMb: Number(parts[1]) || 0,
            vramTotalMb: Number(parts[2]) || 0,
            utilPct: Number(parts[3]) || 0
          });
        }
      );
    });

    const [psRes, gpuInfo] = await Promise.all([psTelemetry, gpuQuery]);
    if (psRes.ok && /^\d+\|-?\d+\|-?\d+\|\d+$/.test(psRes.stdout)) {
      const [c, d, b, p] = psRes.stdout.split('|').map(Number);
      data.cpuPct = c;
      if (d >= 0) data.diskPct = d;
      if (b >= 0) data.battery = { percent: b, plugged: p === 2 || p >= 6 };
    }
    if (gpuInfo) data.gpu = gpuInfo;
  }

  const chunks = [];
  if (data.cpuPct !== null) chunks.push(`**CPU:** ${data.cpuPct}%`);
  chunks.push(`**RAM:** ${data.ramUsedGb}/${data.ramTotalGb} GB (${data.ramPct}% · ${data.ramFreeGb} GB livres)`);
  if (data.diskPct !== null) chunks.push(`**Disco C:** ${data.diskPct}%`);
  if (data.gpu) {
    chunks.push(
      `**GPU:** ${data.gpu.name} · VRAM ${(data.gpu.vramUsedMb / 1024).toFixed(1)}/${(data.gpu.vramTotalMb / 1024).toFixed(1)} GB (${data.gpu.utilPct}%)`
    );
  }
  if (data.battery) {
    chunks.push(`**Bateria:** ${data.battery.percent}%${data.battery.plugged ? ' ⚡' : ''}`);
  }

  const spokenParts = [];
  if (data.cpuPct !== null) spokenParts.push(`CPU em ${data.cpuPct} por cento`);
  spokenParts.push(`memória RAM em ${data.ramPct} por cento, com ${data.ramFreeGb} gigabytes livres`);
  if (data.gpu) spokenParts.push(`GPU em ${data.gpu.utilPct} por cento`);
  if (data.battery) spokenParts.push(`bateria em ${data.battery.percent} por cento`);

  return {
    ok: true,
    telemetry: data,
    message: `💻 **Status do PC**\n${chunks.join(' · ')}`,
    spoken: `${spokenParts.join(', ')}.`
  };
}

async function executeSystemAction(action, params = {}, deps = {}) {
  switch (action) {
    case 'volume':
      return controlVolume(params.command, params.value, deps);
    case 'brightness':
      return controlBrightness(params.command, params.value, deps);
    case 'media':
      return controlMedia(params.command, deps);
    case 'open_app':
      return openAllowedApp(params.app, deps);
    case 'open_mode':
      return openEnvironmentMode(params.mode, deps);
    case 'web_search':
      return openWebSearch(params.query, deps);
    case 'hardware_status':
      return getHardwareTelemetry(deps);
    default:
      return { ok: false, message: `Ação desconhecida: ${action}` };
  }
}

module.exports = {
  APP_ALLOWLIST,
  ENV_MODES,
  controlVolume,
  controlBrightness,
  controlMedia,
  openAllowedApp,
  openEnvironmentMode,
  openWebSearch,
  getHardwareTelemetry,
  executeSystemAction
};
