const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ember', {
  chooseWorkspace: () => ipcRenderer.invoke('ember:workspace'),
  attach: (input) => ipcRenderer.invoke('ember:attach', input),
  chooseGit: () => ipcRenderer.invoke('ember:git'),
});
