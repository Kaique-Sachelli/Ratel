'use strict';

const path = require('node:path');
const fs = require('node:fs');

/**
 * Gerenciador de Pop-up Flutuante Desktop (estilo WhatsApp) e Bandeja do Sistema (System Tray) do Ratel.
 * Exibe notificações com a identidade visual do Ratel (Modo Padrão Claro/Escuro e Modo Dark)
 * por cima da tela do Windows, mesmo com o aplicativo minimizado, em segundo plano ou focado em outro programa.
 */
function createDesktopNotifier({
  app,
  BrowserWindow,
  Tray,
  Menu,
  screen,
  ipcMain,
  shell,
  getMainWindow,
  ensureAppIcon
}) {
  let tray = null;
  let popupWin = null;
  let popupReady = false;
  let activeNotifications = [];
  let notificationsEnabled = true;
  let soundEnabled = true;
  let trayHintShown = false;
  let minimizeHintShown = false;
  let currentTheme = 'dark';
  let currentAdvanced = false;
  let seq = 0;

  const POPUP_WIDTH = 392;
  const CARD_HEIGHT = 96;
  const CARD_GAP = 10;
  const MAX_VISIBLE = 3;

  function computePopupBounds(count = 1) {
    const visibleCount = Math.max(1, Math.min(MAX_VISIBLE, count));
    const height = visibleCount * CARD_HEIGHT + (visibleCount - 1) * CARD_GAP + 28;
    let workArea = { x: 0, y: 0, width: 1920, height: 1040 };
    try {
      if (screen && typeof screen.getPrimaryDisplay === 'function') {
        const display = screen.getPrimaryDisplay();
        if (display && display.workArea) workArea = display.workArea;
      }
    } catch (_) {}

    return {
      width: POPUP_WIDTH,
      height,
      x: Math.max(workArea.x + 8, workArea.x + workArea.width - POPUP_WIDTH - 6),
      y: Math.max(workArea.y + 8, workArea.y + workArea.height - height - 6)
    };
  }

  function ensurePopupWindow() {
    if (popupWin && !popupWin.isDestroyed?.()) {
      return popupWin;
    }
    if (!BrowserWindow || typeof BrowserWindow !== 'function') return null;

    const bounds = computePopupBounds(activeNotifications.length || 1);
    try {
      popupWin = new BrowserWindow({
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        thickFrame: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        closable: false,
        focusable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        show: false,
        hasShadow: false,
        webPreferences: {
          nodeIntegration: true,
          contextIsolation: false,
          backgroundThrottling: false
        }
      });

      if (typeof popupWin.setAlwaysOnTop === 'function') {
        popupWin.setAlwaysOnTop(true, 'screen-saver');
      }
      if (typeof popupWin.setVisibleOnAllWorkspaces === 'function') {
        popupWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }

      popupReady = false;
      const popupHtmlPath = path.join(__dirname, 'desktop-popup.html');

      if (typeof popupWin.loadFile === 'function' && fs.existsSync(popupHtmlPath)) {
        popupWin.loadFile(popupHtmlPath);
      } else if (typeof popupWin.loadURL === 'function') {
        popupWin.loadURL('file://' + popupHtmlPath.replace(/\\/g, '/'));
      }

      if (popupWin.webContents && typeof popupWin.webContents.once === 'function') {
        popupWin.webContents.once('did-finish-load', () => {
          popupReady = true;
          if (activeNotifications.length) {
            syncPopupDisplay(true, activeNotifications.at(-1)?.type || 'info');
          }
        });
      } else {
        popupReady = true;
      }

      if (typeof popupWin.on === 'function') {
        popupWin.on('closed', () => {
          popupWin = null;
          popupReady = false;
        });
      }
    } catch (_) {
      popupWin = null;
    }
    return popupWin;
  }

  function syncPopupDisplay(playSound = false, lastType = 'info') {
    if (!activeNotifications.length) {
      if (popupWin && !popupWin.isDestroyed?.()) {
        popupWin.hide?.();
      }
      return;
    }

    const win = ensurePopupWindow();
    if (!win) return;

    const visibleItems = activeNotifications.slice(-MAX_VISIBLE).map((item) => ({
      id: item.id,
      title: item.title,
      sender: item.sender,
      message: item.message,
      type: item.type,
      iconText: item.iconText,
      timeLabel: item.timeLabel,
      duration: item.duration,
      chatId: item.chatId,
      workspace: item.workspace,
      tab: item.tab
    }));

    const bounds = computePopupBounds(visibleItems.length);
    const renderPayload = {
      items: visibleItems,
      theme: currentTheme,
      advanced: currentAdvanced,
      playSound: Boolean(playSound && soundEnabled),
      lastType
    };

    try {
      if (typeof win.setBounds === 'function') {
        win.setBounds(bounds, false);
      }
      if (win.webContents && typeof win.webContents.send === 'function') {
        win.webContents.send('popup:render', renderPayload);
      }
      if (popupReady && win.webContents && typeof win.webContents.executeJavaScript === 'function') {
        win.webContents
          .executeJavaScript(`window.__renderRatelPopup && window.__renderRatelPopup(${JSON.stringify(renderPayload)})`)
          .catch(() => {});
      }
      if (typeof win.setAlwaysOnTop === 'function') {
        win.setAlwaysOnTop(true, 'screen-saver');
      }
      if (typeof win.showInactive === 'function') {
        win.showInactive();
      } else if (typeof win.show === 'function') {
        win.show();
      }
      if (typeof win.moveTop === 'function') {
        win.moveTop();
      }
    } catch (_) {}
  }

  function dismissNotification(id) {
    const idx = activeNotifications.findIndex((n) => n.id === id);
    if (idx === -1) return;
    const [removed] = activeNotifications.splice(idx, 1);
    if (removed && removed.timer) clearTimeout(removed.timer);
    syncPopupDisplay(false);
  }

  function focusMainAndNavigate(item) {
    const mainWin = typeof getMainWindow === 'function' ? getMainWindow() : null;
    if (mainWin && !mainWin.isDestroyed?.()) {
      if (mainWin.isMinimized?.()) mainWin.restore?.();
      mainWin.show?.();
      mainWin.focus?.();
      if (item && mainWin.webContents && !mainWin.webContents.isDestroyed?.()) {
        mainWin.webContents.send('desktop-notify:clicked', {
          id: item.id,
          chatId: item.chatId || null,
          workspace: item.workspace || null,
          tab: item.tab || null,
          revealPath: item.revealPath || null,
          action: item.action || null
        });
      }
    }
    if (item && item.revealPath && shell && typeof shell.showItemInFolder === 'function' && !mainWin) {
      try { shell.showItemInFolder(item.revealPath); } catch (_) {}
    }
  }

  function pushNotification(rawPayload = {}, playSound = true) {
    if (!notificationsEnabled && !rawPayload.force) return null;

    const message = String(rawPayload.message || '').trim();
    if (!message) return null;

    const mainWin = typeof getMainWindow === 'function' ? getMainWindow() : null;
    if (mainWin) {
      currentAdvanced = Boolean(mainWin.ratelAdvancedMode);
      currentTheme = mainWin.ratelTheme === 'light' ? 'light' : 'dark';
    }

    // Só exibe a notificação flutuante do Windows quando o usuário estiver FORA do app
    // (minimizado, oculto na bandeja ou usando outra janela/programa)
    const isUsingAppRightNow = Boolean(
      mainWin &&
      !mainWin.isDestroyed?.() &&
      mainWin.isVisible?.() &&
      !mainWin.isMinimized?.() &&
      mainWin.isFocused?.()
    );
    if (isUsingAppRightNow && !rawPayload.force) {
      return null;
    }

    const id = `dnotif_${++seq}_${Date.now()}`;
    const duration = Math.max(3000, Math.min(20000, Number(rawPayload.duration) || 7000));
    const nowLabel = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const existing = activeNotifications.find((n) => n.message === message && n.title === rawPayload.title);
    if (existing) {
      if (existing.timer) clearTimeout(existing.timer);
      existing.timeLabel = nowLabel;
      existing.timer = setTimeout(() => dismissNotification(existing.id), duration);
      syncPopupDisplay(false, existing.type);
      return existing.id;
    }

    while (activeNotifications.length >= MAX_VISIBLE) {
      const oldest = activeNotifications.shift();
      if (oldest && oldest.timer) clearTimeout(oldest.timer);
    }

    const item = {
      id,
      title: String(rawPayload.title || 'Ratel').slice(0, 90),
      sender: String(rawPayload.sender || (currentAdvanced ? 'RATEL · MODO DARK' : 'RATEL IA')).slice(0, 60),
      message: message.slice(0, 240),
      type: ['info', 'success', 'warning', 'error'].includes(rawPayload.type) ? rawPayload.type : 'info',
      iconText: rawPayload.iconText || (currentAdvanced ? '◈' : '🦡'),
      timeLabel: nowLabel,
      duration,
      chatId: rawPayload.chatId || null,
      workspace: rawPayload.workspace || null,
      tab: rawPayload.tab || null,
      revealPath: rawPayload.revealPath || null,
      action: rawPayload.action || null,
      timer: null
    };

    item.timer = setTimeout(() => {
      dismissNotification(id);
    }, duration);

    activeNotifications.push(item);
    syncPopupDisplay(playSound, item.type);
    return id;
  }

  function updateAppearance({ theme, advanced } = {}) {
    if (theme) currentTheme = theme === 'light' ? 'light' : 'dark';
    if (typeof advanced === 'boolean') currentAdvanced = advanced;
    if (tray && typeof ensureAppIcon === 'function') {
      try {
        const iconPath = ensureAppIcon(currentAdvanced);
        if (iconPath && fs.existsSync(iconPath)) {
          tray.setImage(iconPath);
        }
      } catch (_) {}
    }
    if (activeNotifications.length) {
      syncPopupDisplay(false);
    }
  }

  function rebuildTrayMenu() {
    if (!tray || !Menu || typeof Menu.buildFromTemplate !== 'function') return;
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Abrir Ratel',
        click: () => focusMainAndNavigate({})
      },
      {
        label: 'Testar Notificação Pop-up',
        click: () => {
          pushNotification({
            title: 'Notificação do Ratel Ativa!',
            sender: currentAdvanced ? 'RATEL · MODO DARK' : 'RATEL DESKTOP',
            message: 'Suas notificações flutuantes estilo WhatsApp estão funcionando perfeitamente.',
            type: 'success',
            force: true
          }, true);
        }
      },
      {
        label: 'Nova Conversa',
        click: () => focusMainAndNavigate({ workspace: 'chat', action: 'new' })
      },
      {
        label: 'Central do Agente (Modo Dark)',
        click: () => focusMainAndNavigate({ workspace: 'studio' })
      },
      {
        label: 'Funções Extras & Conversor',
        click: () => focusMainAndNavigate({ workspace: 'extras', tab: 'converter' })
      },
      { type: 'separator' },
      {
        label: 'Notificações Pop-up Ativas',
        type: 'checkbox',
        checked: notificationsEnabled,
        click: (menuItem) => {
          notificationsEnabled = Boolean(menuItem.checked);
          rebuildTrayMenu();
        }
      },
      {
        label: 'Som das Notificações',
        type: 'checkbox',
        checked: soundEnabled,
        click: (menuItem) => {
          soundEnabled = Boolean(menuItem.checked);
          rebuildTrayMenu();
        }
      },
      { type: 'separator' },
      {
        label: 'Sair Completamente do Ratel',
        click: () => {
          if (app) app.isQuitting = true;
          destroy();
          app?.quit?.();
        }
      }
    ]);
    tray.setContextMenu(contextMenu);
  }

  function ensureTray(advanced = false) {
    currentAdvanced = Boolean(advanced);
    if (tray) {
      updateAppearance({ advanced: currentAdvanced });
      return tray;
    }
    if (!Tray || typeof Tray !== 'function') return null;

    try {
      const iconPath = typeof ensureAppIcon === 'function'
        ? ensureAppIcon(currentAdvanced)
        : path.join(__dirname, currentAdvanced ? 'icon-dark.ico' : 'icon.ico');
      if (!iconPath || !fs.existsSync(iconPath)) return null;

      tray = new Tray(iconPath);
      tray.setToolTip('Ratel — Assistente de IA Local');
      rebuildTrayMenu();

      tray.on('click', () => {
        focusMainAndNavigate({});
      });
      tray.on('double-click', () => {
        focusMainAndNavigate({});
      });
    } catch (_) {
      tray = null;
    }
    return tray;
  }

  function handleWindowMinimize(win) {
    if (!win || !notificationsEnabled) return;
    if (!minimizeHintShown) {
      minimizeHintShown = true;
      pushNotification({
        title: 'Ratel ativo em segundo plano',
        sender: win.ratelAdvancedMode ? 'RATEL · MODO DARK' : 'RATEL DESKTOP',
        message: 'Notificações flutuantes ativas. Você será avisado aqui quando a IA responder ou terminar tarefas.',
        type: 'info',
        duration: 5500
      }, true);
    }
  }

  function handleWindowClose(win, event) {
    if (!win || (app && app.isQuitting)) return false;
    if (!tray) ensureTray(win.ratelAdvancedMode);
    if (!tray) return false;

    if (event && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    win.hide?.();

    if (!trayHintShown) {
      trayHintShown = true;
      pushNotification({
        title: 'Ratel recolhido em segundo plano',
        sender: win.ratelAdvancedMode ? 'RATEL · MODO DARK' : 'RATEL DESKTOP',
        message: 'O Ratel continua rodando perto do relógio do Windows para enviar notificações em segundo plano.',
        type: 'info',
        duration: 5500
      }, true);
    }
    return true;
  }

  function destroy() {
    for (const item of activeNotifications) {
      if (item.timer) clearTimeout(item.timer);
    }
    activeNotifications = [];
    if (popupWin && !popupWin.isDestroyed?.()) {
      try {
        popupWin.destroy?.();
      } catch (_) {}
    }
    popupWin = null;
    if (tray) {
      try {
        tray.destroy?.();
      } catch (_) {}
      tray = null;
    }
  }

  if (ipcMain) {
    ipcMain.handle('desktop-notify:send', (_event, payload) => {
      const id = pushNotification(payload || {}, true);
      return { ok: true, id };
    });

    ipcMain.handle('desktop-notify:dismiss', (_event, id) => {
      dismissNotification(id);
      return { ok: true };
    });

    ipcMain.handle('desktop-notify:get-settings', () => ({
      ok: true,
      enabled: notificationsEnabled,
      sound: soundEnabled
    }));

    ipcMain.handle('desktop-notify:set-settings', (_event, settings = {}) => {
      if (typeof settings.enabled === 'boolean') notificationsEnabled = settings.enabled;
      if (typeof settings.sound === 'boolean') soundEnabled = settings.sound;
      rebuildTrayMenu();
      return { ok: true, enabled: notificationsEnabled, sound: soundEnabled };
    });

    ipcMain.on('desktop-notify:click', (_event, id) => {
      const item = activeNotifications.find((n) => n.id === id);
      dismissNotification(id);
      focusMainAndNavigate(item || {});
    });

    ipcMain.on('desktop-notify:dismiss', (_event, id) => {
      dismissNotification(id);
    });
  }

  return {
    ensureTray,
    pushNotification,
    dismissNotification,
    updateAppearance,
    handleWindowMinimize,
    handleWindowClose,
    destroy,
    getActiveNotifications: () => [...activeNotifications]
  };
}

module.exports = { createDesktopNotifier };
