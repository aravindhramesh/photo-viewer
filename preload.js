const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('photoAPI', {
  openFolder: () => ipcRenderer.invoke('open-folder'),
  listImages: (folderPath) => ipcRenderer.invoke('list-images', folderPath),
  listFolderTree: (rootPath) => ipcRenderer.invoke('list-folder-tree', rootPath),
  chooseSelectsFolder: (defaultPath) => ipcRenderer.invoke('choose-selects-folder', defaultPath),
  getImageUrl: (filePath) => ipcRenderer.invoke('get-image-url', filePath),
  deleteImage: (filePath) => ipcRenderer.invoke('delete-image', filePath),
  moveToSelects: (destinationPath, filePaths, mode) => ipcRenderer.invoke('move-to-selects', destinationPath, filePaths, mode),
});
