'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createDesktopNotifier } = require('../desktop-notifier');

function createMockEnv(initialMainState = {}) {
  const sentMessages = [];
  const ipcHandlers = new Map();
  const ipcListeners = new Map();
  let mainFocused = Boolean(initialMainState.focused);
  let mainShown = initialMainState.visible !== undefined ? Boolean(initialMainState.visible) : true;
  let mainHidden = !mainShown;
  let mainMinimized = Boolean(initialMainState.minimized);
  let trayImage = null;
  const popupWindows = [];

  const mainWin = {
    ratelAdvancedMode: true,
    ratelTheme: 'dark',
    isDestroyed: () => false,
    isVisible: () => mainShown && !mainHidden,
    isMinimized: () => mainMinimized,
    isFocused: () => mainFocused,
    show: () => { mainShown = true; mainHidden = false; mainMinimized = false; },
    hide: () => { mainHidden = true; mainShown = false; mainFocused = false; },
    focus: () => { mainFocused = true; },
    webContents: {
      isDestroyed: () => false,
      send: (channel, data) => sentMessages.push({ target: 'main', channel, data })
    }
  };

  class MockPopupWindow extends EventEmitter {
    constructor(opts) {
      super();
      this.opts = opts;
      this.visible = false;
      this.bounds = { width: opts.width, height: opts.height, x: opts.x, y: opts.y };
      this.webContents = {
        once: (ev, fn) => { if (ev === 'did-finish-load') fn(); },
        send: (channel, data) => sentMessages.push({ target: 'popup', channel, data })
      };
      popupWindows.push(this);
    }
    isDestroyed() { return false; }
    setAlwaysOnTop() {}
    setVisibleOnAllWorkspaces() {}
    loadURL(url) { this.url = url; }
    setBounds(b) { this.bounds = b; }
    showInactive() { this.visible = true; }
    hide() { this.visible = false; }
    destroy() { this.visible = false; }
  }

  class MockTray extends EventEmitter {
    constructor(iconPath) {
      super();
      trayImage = iconPath;
    }
    setToolTip(t) { this.tooltip = t; }
    setContextMenu(m) { this.menu = m; }
    setImage(img) { trayImage = img; }
    destroy() {}
  }

  const MockMenu = {
    buildFromTemplate: (tpl) => tpl
  };

  const ipcMain = {
    handle: (ch, fn) => ipcHandlers.set(ch, fn),
    on: (ch, fn) => ipcListeners.set(ch, fn)
  };

  const screen = {
    getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } })
  };

  const notifier = createDesktopNotifier({
    app: { isQuitting: false, quit: () => {} },
    BrowserWindow: MockPopupWindow,
    Tray: MockTray,
    Menu: MockMenu,
    screen,
    ipcMain,
    shell: {},
    getMainWindow: () => mainWin
  });

  return {
    notifier,
    mainWin,
    popupWindows,
    sentMessages,
    ipcHandlers,
    ipcListeners,
    setMainState: ({ focused, visible, minimized } = {}) => {
      if (typeof focused === 'boolean') mainFocused = focused;
      if (typeof visible === 'boolean') { mainShown = visible; mainHidden = !visible; }
      if (typeof minimized === 'boolean') mainMinimized = minimized;
    },
    getState: () => ({ mainFocused, mainShown, mainHidden, mainMinimized, trayImage })
  };
}

test('DesktopNotifier: pushNotification cria pop-up flutuante com tema do Ratel e empilha até 3 avisos', () => {
  const env = createMockEnv();

  const id1 = env.notifier.pushNotification({
    title: 'Resposta concluída',
    sender: 'RATEL · QWEN3.5:4B',
    message: 'Aqui está o resumo do documento solicitado.',
    type: 'info',
    chatId: 'chat-123'
  });

  assert.ok(id1);
  assert.equal(env.notifier.getActiveNotifications().length, 1);

  const popupRenderMsg = env.sentMessages.find((m) => m.target === 'popup' && m.channel === 'popup:render');
  assert.ok(popupRenderMsg);
  assert.equal(popupRenderMsg.data.advanced, true);
  assert.equal(popupRenderMsg.data.items.length, 1);
  assert.equal(popupRenderMsg.data.items[0].title, 'Resposta concluída');
  assert.equal(popupRenderMsg.data.items[0].chatId, 'chat-123');

  env.notifier.destroy();
});

test('DesktopNotifier: clicar na notificação flutuante restaura a janela principal e navega para a conversa/aba', () => {
  const env = createMockEnv();

  const id = env.notifier.pushNotification({
    title: 'Conversão concluída',
    sender: 'RATEL · FUNÇÕES EXTRAS',
    message: 'planilha.csv convertido com sucesso.',
    type: 'success',
    workspace: 'extras',
    tab: 'converter'
  });

  const clickHandler = env.ipcListeners.get('desktop-notify:click');
  assert.equal(typeof clickHandler, 'function');
  clickHandler({}, id);

  const st = env.getState();
  assert.equal(st.mainShown, true);
  assert.equal(st.mainFocused, true);

  const navMsg = env.sentMessages.find((m) => m.target === 'main' && m.channel === 'desktop-notify:clicked');
  assert.ok(navMsg);
  assert.equal(navMsg.data.workspace, 'extras');
  assert.equal(navMsg.data.tab, 'converter');

  env.notifier.destroy();
});

test('DesktopNotifier: fechar janela minimiza para a Bandeja do Sistema (System Tray) e avisa em segundo plano', () => {
  const env = createMockEnv();
  env.notifier.ensureTray(true);

  let defaultPrevented = false;
  const intercepted = env.notifier.handleWindowClose(env.mainWin, {
    preventDefault: () => { defaultPrevented = true; }
  });

  assert.equal(intercepted, true);
  assert.equal(defaultPrevented, true);
  assert.equal(env.getState().mainHidden, true);
  assert.equal(env.notifier.getActiveNotifications().length, 1);
  assert.ok(env.notifier.getActiveNotifications()[0].title.includes('segundo plano'));

  env.notifier.handleWindowMinimize(env.mainWin);
  assert.equal(env.notifier.getActiveNotifications().length, 2);

  env.notifier.destroy();
});

test('DesktopNotifier: janela do pop-up é transparente sem borda dupla e só aparece quando usuário está fora do app', () => {
  const env = createMockEnv({ visible: true, focused: true, minimized: false });

  // Usuário focado dentro do app: não deve abrir pop-up do Windows
  const suppressedId = env.notifier.pushNotification({
    title: 'Tudo certo',
    message: 'Modo padrão restaurado.',
    type: 'success'
  });
  assert.equal(suppressedId, null);
  assert.equal(env.notifier.getActiveNotifications().length, 0);
  assert.equal(env.popupWindows.length, 0);

  // Usuário saiu do app (perdeu foco): deve exibir o pop-up flutuante sem segunda borda
  env.setMainState({ focused: false });
  const visibleId = env.notifier.pushNotification({
    title: 'Resposta concluída',
    message: 'Sua análise está pronta.',
    type: 'info'
  });
  assert.ok(visibleId);
  assert.equal(env.notifier.getActiveNotifications().length, 1);
  assert.equal(env.popupWindows.length, 1);

  const popupOpts = env.popupWindows[0].opts;
  assert.equal(popupOpts.frame, false);
  assert.equal(popupOpts.transparent, true);
  assert.equal(popupOpts.backgroundColor, '#00000000');
  assert.equal(popupOpts.thickFrame, false);
  assert.equal(popupOpts.hasShadow, false);

  env.notifier.destroy();
});
