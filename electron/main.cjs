const { app, BrowserWindow, dialog, ipcMain, shell, session, Menu } = require('electron');
const { parseArgs } = require('node:util');
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const os = require('node:os');

app.setName('Ember Workspace');
let window, service, quitting=false, configFile, settings={};
function trusted(event) {
  if(!window || !event.senderFrame || event.sender.id!==window.webContents.id || event.senderFrame.parent || new URL(event.senderFrame.url).origin!==service.url) throw Error('Only the Ember workspace window can open native dialogs.');
}
async function saveSettings(update) {
  settings={...settings,...update};
  const tmp=configFile+'.tmp';
  await fs.writeFile(tmp,JSON.stringify(settings,null,2)+'\n',{mode:0o600});
  await fs.rename(tmp,configFile);
}
async function bootstrap() {
  const { values }=parseArgs({args:process.argv.slice(app.isPackaged?1:2),strict:false,options:{dev:{type:'boolean'},workspace:{type:'string'},port:{type:'string'}}});
  const { startService,startDevelopment,repoRoot }=await import('./service.mjs');
  configFile=path.join(app.getPath('userData'),'ember-shell.json');
  await fs.mkdir(path.dirname(configFile),{recursive:true});
  settings=await fs.readFile(configFile,'utf8').then(JSON.parse).catch(()=>({}));
  const explicit=values.workspace||process.env.EMBER_WORKSPACE||settings?.root;
  const root=explicit||path.join(os.homedir(),'EmberWorkspace');
  const dev=values.dev&&!app.isPackaged;
  const port=Number(values.port??(dev?4321:0));
  if(!Number.isInteger(port)||port<0||port>65535||(dev&&port===0))throw Error('Use a valid loopback port (1–65535; 0 allows an automatic production port).');
  if(!dev)await fs.access(path.join(repoRoot,'astro-app','dist','index.html')).catch(()=>{throw Error('Build Astro first: npx astro build --root astro-app');});
  service=await (dev?startDevelopment:startService)({root,port,seed:false,gitBinary:settings?.binary||process.env.EMBER_GIT_BINARY});
  session.defaultSession.setPermissionRequestHandler((_web,_permission,reply)=>reply(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  ipcMain.handle('ember:workspace',async event=>{
    trusted(event);
    const {canceled,filePaths}=await dialog.showOpenDialog(window,{title:'Open Ember workspace directory',properties:['openDirectory','createDirectory'],defaultPath:service.workspace.root});
    if(canceled||!filePaths[0])return null;
    const next=await service.open(filePaths[0]);await saveSettings({root:next.root});return next;
  });
  ipcMain.handle('ember:attach',async(event,args)=>{
    trusted(event);
    const selected=service.workspace;
    const { fileLimit }=await import('../packages/core-schema-and-agent-bridge/office.mjs');
    const {canceled,filePaths}=await dialog.showOpenDialog(window,{title:'Attach a local document or visual',properties:['openFile'],filters:[{name:'Supported workspace files',extensions:['svg','png','jpg','jpeg','webp','csv','docx','xlsx','pptx','pdf']}]});
    const chosen=filePaths[0];if(canceled||!chosen)return null;
    if(service.workspace!==selected)throw Error('Workspace changed while the attachment dialog was open. Try again.');
    const stat=await fs.lstat(chosen);
    if(!stat.isFile()||stat.isSymbolicLink()||!stat.size||stat.size>fileLimit)throw Error('Select a regular file no larger than 12 MiB.');
    const result=await selected.attachment(args.projectId,args.artifactId,path.basename(chosen),await fs.readFile(chosen),{expectedRevision:args.expectedRevision,expectedEtag:args.expectedEtag,actor:'Workspace'});
    return {asset:result.asset,document:result.document};
  });
  ipcMain.handle('ember:git',async event=>{
    trusted(event);
    const selected=service.workspace;
    const {canceled,filePaths}=await dialog.showOpenDialog(window,{title:'Select a trusted Git-compatible executable',properties:['openFile'],...(process.platform==='win32'?{filters:[{name:'Executable',extensions:['exe']}]}:{})});
    if(canceled||!filePaths[0])return null;
    if(service.workspace!==selected)throw Error('Workspace changed while selecting a Git client.');
    const binary=await fs.realpath(filePaths[0]);
    if(!(await fs.stat(binary)).isFile() || (process.platform==='win32' && !/\.exe$/i.test(binary)))throw Error('Choose a regular Git executable.');
    if(process.platform!=='win32')await fs.access(binary,constants.X_OK);
    const { resolveGit }=await import('../packages/core-schema-and-agent-bridge/git.mjs');
    const test=await resolveGit(selected.root,binary,true);
    if(test.binary!==binary)throw Error('The chosen binary did not respond to git --version.');
    service.setGitBinary(binary);await saveSettings({binary});return {binary};
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label:'File', submenu:[{label:'Reload workspace',role:'reload'},{type:'separator'},{role:'quit'}] },
    { role:'editMenu' }, { role:'viewMenu' }, { role:'windowMenu' },
  ]));
  createWindow();
}
function createWindow() {
  window=new BrowserWindow({title:'Ember Workspace',width:1440,height:950,minWidth:850,minHeight:580,backgroundColor:'#0d1015',show:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webviewTag:false,spellcheck:false}});
  window.webContents.on('will-navigate',(event,target)=>{try{if(new URL(target).origin!==service.url)event.preventDefault();}catch{event.preventDefault();}});
  window.webContents.on('will-attach-webview',event=>event.preventDefault());
  window.webContents.setWindowOpenHandler(({url})=>{
    try{const target=new URL(url);if(['http:','https:'].includes(target.protocol)&&!target.username&&!target.password)void shell.openExternal(target.href);}catch{/* Ignore invalid links. */}
    return {action:'deny'};
  });
  window.once('ready-to-show',()=>window?.show());
  window.on('closed',()=>{window=null;});
  window.loadURL(service.url).catch(error=>{dialog.showErrorBox('Ember could not open the workbench',String(error));app.quit();});
}
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{if(window){if(window.isMinimized())window.restore();window.focus();}});
  app.whenReady().then(bootstrap).catch(error=>{dialog.showErrorBox('Ember workspace setup',String(error.message||error));app.quit();});
  app.on('activate',()=>{if(service&&!window)createWindow();});
  app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
  app.on('before-quit',event=>{if(service&&!quitting){event.preventDefault();quitting=true;service.close().catch(()=>{}).finally(()=>app.quit());}});
}
