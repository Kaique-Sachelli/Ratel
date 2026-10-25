'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const {EventEmitter} = require('node:events');
const {createRequire} = require('node:module');

function mainFixture(t) {
  const parent = path.resolve(__dirname, '.tmp');
  fs.mkdirSync(parent, {recursive:true});
  const root = fs.mkdtempSync(path.join(parent, 'ratel-mode-test-'));
  t.after(() => {
    assert.equal(path.dirname(root), parent);
    assert.ok(path.basename(root).startsWith('ratel-mode-test-'));
    fs.rmSync(root, {recursive:true,force:true});
  });
  const events = new Map(); const windows = []; const shortcuts = [];
  class Window extends EventEmitter {
    constructor(options) { super(); this.options=options; windows.push(this); }
    static fromWebContents() { return windows.at(-1); }
    setIcon(icon) { this.icon=icon; }
    setBackgroundColor(color) { this.background=color; }
    setTitleBarOverlay(overlay) { this.overlay=overlay; }
    setMenuBarVisibility() {}
    loadFile(file) { this.file=file; }
  }
  const app=Object.assign(new EventEmitter(), {
    getPath:()=>root, requestSingleInstanceLock:()=>false, quit:()=>{},
    whenReady:()=>Promise.resolve(),setAppUserModelId:()=>{}
  });
  const electron={app,BrowserWindow:Window,ipcMain:{handle:()=>{},on:(key,fn)=>events.set(key,fn)},dialog:{},
    shell:{writeShortcutLink:(...args)=>{shortcuts.push(args);return true;}}};
  const actualRequire=createRequire(path.resolve(__dirname,'../main.js'));
  const scope={require:name=>name==='electron'?electron:actualRequire(name),__dirname:path.resolve(__dirname,'..'),
    process,console,Map,Set,Buffer,URL,AbortController,AbortSignal,fetch,TextDecoder,setTimeout,clearTimeout,setInterval,clearInterval};
  vm.createContext(scope);
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../main.js'),'utf8'),scope);
  return {root,scope,events,windows,shortcuts};
}

test('troca ícone e barra nativa, mantém preto/vermelho mesmo com preferência clara e restaura o original',t=>{
  const f=mainFixture(t);
  const original=fs.readFileSync(path.resolve(__dirname,'../icon.ico'));
  vm.runInContext('createWindow()',f.scope);
  const win=f.windows[0];
  f.events.get('window:set-mode')({sender:{}},true);
  assert.ok(win.icon.endsWith('icon-dark.ico'));
  assert.equal(win.overlay.color,'#050507');assert.equal(win.overlay.symbolColor,'#FF4056');
  f.events.get('window:set-theme')({sender:{}},'light');
  assert.equal(win.overlay.color,'#050507');assert.equal(win.background,'#050507');
  const png=fs.readFileSync(path.resolve(__dirname,'../icon-dark.png'));
  const chunks=[];
  for(let offset=8;offset<png.length;) {
    const size=png.readUInt32BE(offset);
    if(png.toString('ascii',offset+4,offset+8)==='IDAT')chunks.push(png.subarray(offset+8,offset+8+size));
    offset+=12+size;
  }
  const pixels=zlib.inflateSync(Buffer.concat(chunks));
  const colors=new Set();
  for(let y=0;y<256;y++)for(let x=0;x<256;x++) {
    const i=y*1025+1+x*4;
    if(pixels[i+3]===255)colors.add(`${pixels[i]},${pixels[i+1]},${pixels[i+2]}`);
  }
  assert.ok(colors.has('255,64,86'));assert.ok(colors.has('8,8,11'));
  assert.ok(!colors.has('232,163,23'),'dark icon contains no honey accent');
  f.events.get('window:set-mode')({sender:{}},false);
  assert.ok(win.icon.endsWith(path.sep+'icon.ico'));
  assert.equal(win.overlay.color,'#EFEDE8');assert.equal(win.background,'#EFEDE8');
  assert.deepEqual(fs.readFileSync(path.resolve(__dirname,'../icon.ico')),original);
});

test('abre a janela com o ícone e as cores do Modo Dark salvo',t=>{
  const f=mainFixture(t);
  fs.writeFileSync(path.join(f.root,'ratel-state.json'),JSON.stringify({advancedMode:true,theme:'light',chats:[]}));
  vm.runInContext('createWindow()',f.scope);
  const win=f.windows[0];
  assert.equal(win.ratelAdvancedMode,true);assert.equal(win.ratelTheme,'light');
  assert.equal(win.options.backgroundColor,'#050507');
  assert.equal(win.options.titleBarOverlay.symbolColor,'#FF4056');
  assert.ok(win.options.icon.endsWith('icon-dark.ico'));
});
