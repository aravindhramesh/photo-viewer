const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('photoAPI', {
  openFolder: () => ipcRenderer.invoke('open-folder'),
  listImages: (folderPath) => ipcRenderer.invoke('list-images', folderPath),
  getImageUrl: (filePath) => ipcRenderer.invoke('get-image-url', filePath),
  deleteImage: (filePath) => ipcRenderer.invoke('delete-image', filePath),
  moveToSelects: (folderPath, filePaths) => ipcRenderer.invoke('move-to-selects', folderPath, filePaths),
});
