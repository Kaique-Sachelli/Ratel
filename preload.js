const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ratelDesktop', {
  isDesktop: true,
  productivityLoad: input => ipcRenderer.invoke('productivity:load',input),
  productivityPolicy: input => ipcRenderer.invoke('productivity:policy',input),
  productivityRevoke: input => ipcRenderer.invoke('productivity:revoke',input),
  productivityLaunch: input => ipcRenderer.invoke('productivity:launch',input),
  productivityShortcutSave: input => ipcRenderer.invoke('productivity:shortcut-save',input),
  productivityShortcutDelete: input => ipcRenderer.invoke('productivity:shortcut-delete',input),
  productivityHistory: input => ipcRenderer.invoke('productivity:history',input),
  productivityUndo: input => ipcRenderer.invoke('productivity:undo',input),
  productivitySearch: input => ipcRenderer.invoke('productivity:search',input),
  productivityReveal: input => ipcRenderer.invoke('productivity:reveal',input),
  productivityDiagnostics: input => ipcRenderer.invoke('productivity:diagnostics',input),
  updateMemory: input => ipcRenderer.invoke('memory:update',input),
  setChatMemory: input => ipcRenderer.invoke('memory:chat-policy',input),
  onProductivityChanged: callback => { const listener=(_event,data)=>callback(data); ipcRenderer.on('productivity:changed',listener); return ()=>ipcRenderer.removeListener('productivity:changed',listener); },
  checkOllama: (host) => ipcRenderer.invoke('ollama:check', host),
  warmupModel: (host, model) => ipcRenderer.invoke('ollama:warmup', { host, model }),
  unloadModels: (host) => ipcRenderer.invoke('ollama:unload', host),
  deleteModel: (host, model) => ipcRenderer.invoke('ollama:delete-model', { host, model }),
  startOllama: () => ipcRenderer.invoke('ollama:start'),
  getLaunchTools: () => ipcRenderer.invoke('ollama:tools'),
  pickFolder: (currentPath) => ipcRenderer.invoke('dialog:pick-folder', currentPath),
  pickAgentFolder: (currentPath) => ipcRenderer.invoke('files:pick-folder', currentPath),
  builderCreateWorkspace: (appName) => ipcRenderer.invoke('builder:create-workspace', appName),
  builderReadProject: (rootPath) => ipcRenderer.invoke('builder:read-project', rootPath),
  builderOpenFolder: (targetPath) => ipcRenderer.invoke('builder:open-folder', targetPath),
  onBuilderFileChanged: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('builder:file-changed', listener);
    return () => ipcRenderer.removeListener('builder:file-changed', listener);
  },
  converterPickFiles: () => ipcRenderer.invoke('converter:pick-files'),
  converterInspectPaths: (filePaths) => ipcRenderer.invoke('converter:inspect-paths', filePaths),
  converterPickOutputDir: (currentDir) => ipcRenderer.invoke('converter:pick-output-dir', currentDir),
  converterConvertFile: (payload) => ipcRenderer.invoke('converter:convert', payload),
  converterInspectFile: (filePath) => ipcRenderer.invoke('converter:inspect-file', filePath),
  converterRevealFile: (targetPath) => ipcRenderer.invoke('converter:reveal-file', targetPath),
  converterOpenFile: (targetPath) => ipcRenderer.invoke('converter:open-file', targetPath),
  videoGetConfig: () => ipcRenderer.invoke('video:get-config'),
  videoSaveConfig: (config) => ipcRenderer.invoke('video:save-config', config),
  videoPickImages: () => ipcRenderer.invoke('video:pick-images'),
  videoSaveCopy: (payload) => ipcRenderer.invoke('video:save-copy', payload),
  videoGenerate: (payload) => ipcRenderer.invoke('video:generate', payload),
  purgeAnonMedia: () => ipcRenderer.invoke('anon-media:purge'),
  onVideoStatus: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('video:status', listener);
    return () => ipcRenderer.removeListener('video:status', listener);
  },
  desktopNotify: (payload) => ipcRenderer.invoke('desktop-notify:send', payload),
  desktopNotifyDismiss: (id) => ipcRenderer.invoke('desktop-notify:dismiss', id),
  desktopNotifyGetSettings: () => ipcRenderer.invoke('desktop-notify:get-settings'),
  desktopNotifySetSettings: (settings) => ipcRenderer.invoke('desktop-notify:set-settings', settings),
  onDesktopNotificationClicked: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('desktop-notify:clicked', listener);
    return () => ipcRenderer.removeListener('desktop-notify:clicked', listener);
  },
  pickFiles: () => ipcRenderer.invoke('dialog:pick-files'),
  parseFile: (payload) => ipcRenderer.invoke('dialog:parse-file', payload),
  exportChat: (payload) => ipcRenderer.invoke('dialog:export-chat', payload),
  setWindowTheme: (theme) => ipcRenderer.send('window:set-theme', theme),
  setWindowMode: (advanced) => ipcRenderer.send('window:set-mode', advanced),
  studioLoad: () => ipcRenderer.invoke('studio:load'),
  studioCreate: (config) => ipcRenderer.invoke('studio:create', config),
  studioSelect: (id) => ipcRenderer.invoke('studio:select', id),
  studioResume: () => ipcRenderer.invoke('studio:resume'),
  studioPause: () => ipcRenderer.invoke('studio:pause'),
  studioDeepen: (instruction) => ipcRenderer.invoke('studio:deepen', instruction),
  studioBrowser: () => ipcRenderer.invoke('studio:browser'),
  studioChat: (message) => ipcRenderer.invoke('studio:chat', message),
  studioMark: (id, status) => ipcRenderer.invoke('studio:mark', { id, status }),
  studioLedger: (payload) => ipcRenderer.invoke('studio:ledger', payload),
  studioExport: () => ipcRenderer.invoke('studio:export'),
  onStudioChanged: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('studio:changed', listener);
    return () => ipcRenderer.removeListener('studio:changed', listener);
  },
  launchTool: (payload) => ipcRenderer.invoke('ollama:launch', payload),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  loadState: () => ipcRenderer.invoke('storage:load'),
  saveState: (data) => ipcRenderer.invoke('storage:save', data),
  listMemories: (payload) => ipcRenderer.invoke('memory:list', payload),
  memoryContext: (payload) => ipcRenderer.invoke('memory:context', payload),
  deleteMemory: (id) => ipcRenderer.invoke('memory:delete', id),
  clearMemories: () => ipcRenderer.invoke('memory:clear'),
  setMemoryEnabled: (enabled) => ipcRenderer.invoke('memory:enabled', enabled),
  connectObsidian: (currentPath) => ipcRenderer.invoke('memory:obsidian-connect', currentPath),
  disconnectObsidian: () => ipcRenderer.invoke('memory:obsidian-disconnect'),
  syncObsidian: () => ipcRenderer.invoke('memory:obsidian-sync'),
  onMemoriesChanged: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('memory:changed', listener);
    return () => ipcRenderer.removeListener('memory:changed', listener);
  },

  checkForge: (payload) => ipcRenderer.invoke('forge:check', payload),
  startForge: (payload) => ipcRenderer.invoke('forge:start', payload),
  saveGeneratedImage: (payload) => ipcRenderer.invoke('forge:save-image', payload),

  voiceListenStart: (options) => ipcRenderer.invoke('voice:listen-start', options),
  voiceListenStop: () => ipcRenderer.invoke('voice:listen-stop'),
  voiceSpeak: (payload) => ipcRenderer.invoke('voice:speak', payload),
  voiceSpeakStop: () => ipcRenderer.invoke('voice:speak-stop'),
  voiceSynthesizeNeural: (payload) => ipcRenderer.invoke('voice:synthesize-neural', payload),

  checkProviders: () => ipcRenderer.invoke('providers:check'),
  providerAction: (payload) => ipcRenderer.invoke('providers:action', payload),

  streamProviderChat: (payload, callbacks) => {
    const requestId = payload.requestId;
    const prefix = payload.providerId === 'files' ? 'files' : 'providers';

    const onChunk = (_event, data) => {
      if (data && data.requestId === requestId && callbacks.onChunk) {
        callbacks.onChunk(data.content || '', data.thinking || '', data.meta || null);
      }
    };

    const onDone = (_event, data) => {
      if (data && data.requestId === requestId) {
        cleanup();
        if (callbacks.onDone) callbacks.onDone(data);
      }
    };

    const onError = (_event, data) => {
      if (data && data.requestId === requestId) {
        cleanup();
        if (callbacks.onError) callbacks.onError(data);
      }
    };

    function cleanup() {
      ipcRenderer.removeListener('providers:chat-chunk', onChunk);
      ipcRenderer.removeListener('providers:chat-done', onDone);
      ipcRenderer.removeListener('providers:chat-error', onError);
    }

    ipcRenderer.on('providers:chat-chunk', onChunk);
    ipcRenderer.on('providers:chat-done', onDone);
    ipcRenderer.on('providers:chat-error', onError);

    ipcRenderer.send(`${prefix}:chat-stream`, payload);

    return () => {
      cleanup();
      ipcRenderer.send(`${prefix}:chat-abort`, requestId);
    };
  },

  generateImage: (payload, callbacks) => {
    const requestId = payload.requestId;

    const onStatus = (_event, data) => {
      if (data && data.requestId === requestId && callbacks.onStatus) {
        callbacks.onStatus(data);
      }
    };

    const onDone = (_event, data) => {
      if (data && data.requestId === requestId) {
        cleanup();
        if (callbacks.onDone) callbacks.onDone(data);
      }
    };

    const onError = (_event, data) => {
      if (data && data.requestId === requestId) {
        cleanup();
        if (callbacks.onError) callbacks.onError(data);
      }
    };

    function cleanup() {
      ipcRenderer.removeListener('forge:status', onStatus);
      ipcRenderer.removeListener('forge:done', onDone);
      ipcRenderer.removeListener('forge:error', onError);
    }

    ipcRenderer.on('forge:status', onStatus);
    ipcRenderer.on('forge:done', onDone);
    ipcRenderer.on('forge:error', onError);

    ipcRenderer.send('forge:txt2img', payload);

    return () => {
      cleanup();
      ipcRenderer.send('forge:abort', requestId);
    };
  },

  pullModel: (payload, callbacks) => {
    const pullId = payload.pullId;

    const onProgress = (_event, data) => {
      if (data && data.pullId === pullId && callbacks.onProgress) {
        callbacks.onProgress(data);
      }
    };

    const onDone = (_event, data) => {
      if (data && data.pullId === pullId) {
        cleanup();
        if (callbacks.onDone) callbacks.onDone(data);
      }
    };

    const onError = (_event, data) => {
      if (data && data.pullId === pullId) {
        cleanup();
        if (callbacks.onError) callbacks.onError(data);
      }
    };

    function cleanup() {
      ipcRenderer.removeListener('ollama:pull-progress', onProgress);
      ipcRenderer.removeListener('ollama:pull-done', onDone);
      ipcRenderer.removeListener('ollama:pull-error', onError);
    }

    ipcRenderer.on('ollama:pull-progress', onProgress);
    ipcRenderer.on('ollama:pull-done', onDone);
    ipcRenderer.on('ollama:pull-error', onError);

    ipcRenderer.send('ollama:pull-stream', payload);

    return () => {
      cleanup();
      ipcRenderer.send('ollama:pull-abort', pullId);
    };
  },

  streamChat: (payload, callbacks) => {
    const requestId = payload.requestId;

    const onChunk = (_event, data) => {
      if (data && data.requestId === requestId && callbacks.onChunk) {
        callbacks.onChunk(data.content || '', data.thinking || '');
      }
    };

    const onDone = (_event, data) => {
      if (data && data.requestId === requestId) {
        cleanup();
        if (callbacks.onDone) callbacks.onDone(data);
      }
    };

    const onError = (_event, data) => {
      if (data && data.requestId === requestId) {
        cleanup();
        if (callbacks.onError) callbacks.onError(data);
      }
    };

    function cleanup() {
      ipcRenderer.removeListener('ollama:chat-chunk', onChunk);
      ipcRenderer.removeListener('ollama:chat-done', onDone);
      ipcRenderer.removeListener('ollama:chat-error', onError);
    }

    ipcRenderer.on('ollama:chat-chunk', onChunk);
    ipcRenderer.on('ollama:chat-done', onDone);
    ipcRenderer.on('ollama:chat-error', onError);

    ipcRenderer.send('ollama:chat-stream', payload);

    return () => {
      cleanup();
      ipcRenderer.send('ollama:chat-abort', requestId);
    };
  },

  // Gerenciador de Modelos Profissionais Forge (4GB VRAM) & Pipeline 3 Etapas
  forgeModelsList: (opts) => ipcRenderer.invoke('forge-models:list', opts || {}),
  forgeModelsSetActive: (opts) => ipcRenderer.invoke('forge-models:set-active', opts || {}),
  forgeModelsDownload: (opts) => ipcRenderer.invoke('forge-models:download', opts || {}),
  forgeModelsCancelDownload: (id) => ipcRenderer.invoke('forge-models:cancel-download', id),
  onForgeModelsDownloadProgress: (callback) => {
    const listener = (_event, data) => {
      if (typeof callback === 'function') callback(data);
    };
    ipcRenderer.on('forge-models:download-progress', listener);
    return () => ipcRenderer.removeListener('forge-models:download-progress', listener);
  },

  // Agente Prospector de Clientes (Google Maps + Verificador de Sites)
  mapsProspectorLoad: () => ipcRenderer.invoke('maps-prospector:load'),
  mapsProspectorStart: (opts) => ipcRenderer.invoke('maps-prospector:start', opts || {}),
  mapsProspectorPause: () => ipcRenderer.invoke('maps-prospector:pause'),
  mapsProspectorAddManual: (opts) => ipcRenderer.invoke('maps-prospector:add-manual', opts || {}),
  mapsProspectorUpdateLead: (opts) => ipcRenderer.invoke('maps-prospector:update-lead', opts || {}),
  mapsProspectorVerifySite: (id) => ipcRenderer.invoke('maps-prospector:verify-site', id),
  mapsProspectorDeleteLead: (id) => ipcRenderer.invoke('maps-prospector:delete-lead', id),
  mapsProspectorClear: () => ipcRenderer.invoke('maps-prospector:clear'),
  mapsProspectorPitch: (opts) => ipcRenderer.invoke('maps-prospector:pitch', opts || {}),
  mapsProspectorOpenMaps: (opts) => ipcRenderer.invoke('maps-prospector:open-maps', opts || {}),
  mapsProspectorExport: (opts) => ipcRenderer.invoke('maps-prospector:export', opts || {}),
  onMapsProspectorChanged: (callback) => {
    const listener = (_event, state) => {
      if (typeof callback === 'function') callback(state);
    };
    ipcRenderer.on('maps-prospector:changed', listener);
    return () => ipcRenderer.removeListener('maps-prospector:changed', listener);
  },

  // Estúdio de Criação de Conteúdo com IA (Ratel + Gemini — 9 Etapas + Mobile LAN)
  contentStudioLoad: () => ipcRenderer.invoke('content-studio:load'),
  contentStudioSaveConfig: (patch) => ipcRenderer.invoke('content-studio:save-config', patch || {}),
  contentStudioStart: (overrides) => ipcRenderer.invoke('content-studio:start', overrides || {}),
  contentStudioPause: () => ipcRenderer.invoke('content-studio:pause'),
  contentStudioResume: () => ipcRenderer.invoke('content-studio:resume'),
  contentStudioCancel: () => ipcRenderer.invoke('content-studio:cancel'),
  contentStudioApprove: () => ipcRenderer.invoke('content-studio:approve'),
  contentStudioSyncDrive: (folderUrl) => ipcRenderer.invoke('content-studio:sync-drive', folderUrl || ''),
  contentStudioApplyPrifma: () => ipcRenderer.invoke('content-studio:apply-prifma'),
  contentStudioOpenGemini: (payload) => ipcRenderer.invoke('content-studio:open-gemini', payload || {}),
  contentStudioPickAudio: () => ipcRenderer.invoke('content-studio:pick-audio'),
  contentStudioPickOutputDir: () => ipcRenderer.invoke('content-studio:pick-output-dir'),
  contentStudioOpenFolder: (folderPath) => ipcRenderer.invoke('content-studio:open-folder', folderPath),
  contentStudioOpenFile: (filePath) => ipcRenderer.invoke('content-studio:open-file', filePath),
  contentStudioMobileStart: (port) => ipcRenderer.invoke('content-studio:mobile-start', port || 4789),
  contentStudioMobileStop: () => ipcRenderer.invoke('content-studio:mobile-stop'),
  onContentStudioChanged: (callback) => {
    const listener = (_event, state) => {
      if (typeof callback === 'function') callback(state);
    };
    ipcRenderer.on('content-studio:changed', listener);
    return () => ipcRenderer.removeListener('content-studio:changed', listener);
  },

  // Cyber Lab — Ambiente Isolado de Cibersegurança (Modelo Híbrido)
  cyberLabLoad: () => ipcRenderer.invoke('cyber-lab:load'),
  cyberLabSaveConfig: (patch) => ipcRenderer.invoke('cyber-lab:save-config', patch || {}),
  cyberLabPickDataset: () => ipcRenderer.invoke('cyber-lab:pick-dataset'),
  cyberLabImportDataset: (filePath) => ipcRenderer.invoke('cyber-lab:import-dataset', filePath),
  cyberLabClearDataset: () => ipcRenderer.invoke('cyber-lab:clear-dataset'),
  cyberLabBuildContext: (query) => ipcRenderer.invoke('cyber-lab:build-context', query || ''),
  cyberLabSaveHistory: (history) => ipcRenderer.invoke('cyber-lab:save-history', history || []),
  cyberLabClearHistory: () => ipcRenderer.invoke('cyber-lab:clear-history'),
  cyberLabOpenModelsDir: () => ipcRenderer.invoke('cyber-lab:open-models-dir'),

  // Gerenciador Inteligente de Contexto, Checkpoints (Obsidian) & RAM/VRAM
  contextGetConfig: () => ipcRenderer.invoke('context:get-config'),
  contextUpdateConfig: (patch) => ipcRenderer.invoke('context:update-config', patch || {}),
  contextCreateCheckpoint: (payload) => ipcRenderer.invoke('context:create-checkpoint', payload || {}),
  contextGetLatest: (chatId) => ipcRenderer.invoke('context:get-latest', chatId),
  contextOpenDir: (projectName) => ipcRenderer.invoke('context:open-dir', projectName || 'Geral'),
  resourcesGetStatus: () => ipcRenderer.invoke('resources:get-status'),
  resourcesUpdateConfig: (patch) => ipcRenderer.invoke('resources:update-config', patch || {}),
  resourcesUnloadAll: (opts) => ipcRenderer.invoke('resources:unload-all', opts || {}),
  resourcesAcquireGpu: (owner, opts) => ipcRenderer.invoke('resources:acquire-gpu', { owner, ...(opts || {}) }),

  // Celulares Auxiliares na LAN (Opção 2)
  lanWorkerGetState: () => ipcRenderer.invoke('lan-worker:get-state'),
  lanWorkerUpdateConfig: (patch) => ipcRenderer.invoke('lan-worker:update-config', patch || {}),
  lanWorkerTest: (customUrl) => ipcRenderer.invoke('lan-worker:test', customUrl || ''),
  lanWorkerChat: (opts) => ipcRenderer.invoke('lan-worker:chat', opts || {}),
  lanWorkerCompanionStart: (port) => ipcRenderer.invoke('lan-worker:companion-start', port || 4791),
  lanWorkerCompanionStop: () => ipcRenderer.invoke('lan-worker:companion-stop'),

  // Ponte USB Automática (ADB + Ratel Node APK)
  usbBridgeListDevices: () => ipcRenderer.invoke('usb-bridge:list-devices'),
  usbBridgeBindRole: (serial, role) => ipcRenderer.invoke('usb-bridge:bind-role', { serial, role }),
  usbBridgeInstallApk: (serial) => ipcRenderer.invoke('usb-bridge:install-apk', serial),

  // Núcleo Jarvis — Comandos instantâneos de hardware, mídia e telemetria
  jarvisExecute: (action, params) => ipcRenderer.invoke('jarvis:execute', { action, params: params || {} }),
  jarvisHardwareStatus: () => ipcRenderer.invoke('jarvis:hardware-status'),

  // Diretor & Equipe IA (7 Setores · 12 Especialistas · 50 Habilidades · V3.1)
  directorLoad: () => ipcRenderer.invoke('director:load'),
  directorSaveProfile: (profile) => ipcRenderer.invoke('director:save-profile', profile),
  directorSelectProfile: (profileId) => ipcRenderer.invoke('director:select-profile', profileId),
  directorRun: (payload) => ipcRenderer.invoke('director:run', payload || {}),
  directorStop: () => ipcRenderer.invoke('director:stop'),
  directorApproveRun: (runId, status) => ipcRenderer.invoke('director:approve-run', { runId, status }),
  directorPromoteTemplate: (payload) => ipcRenderer.invoke('director:promote-template', payload || {}),
  directorDeleteTemplate: (templateId) => ipcRenderer.invoke('director:delete-template', templateId),
  directorSavePlaybook: (payload) => ipcRenderer.invoke('director:save-playbook', payload || {}),
  directorResetPlaybook: (playbookId) => ipcRenderer.invoke('director:reset-playbook', playbookId),
  onDirectorProgress: (callback) => {
    const listener = (_event, data) => {
      if (typeof callback === 'function') callback(data);
    };
    ipcRenderer.on('director:progress', listener);
    return () => ipcRenderer.removeListener('director:progress', listener);
  }
});
