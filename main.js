const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.heic',
  '.tiff',
  '.tif',
  '.bmp',
  '.avif',
]);

let mainWindow;

function createWindow() {
  const windowOptions = {
    width: 1280,
    height: 860,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: false,
  };

  if (process.platform === 'darwin') {
    windowOptions.titleBarStyle = 'hiddenInset';
    windowOptions.trafficLightPosition = { x: 16, y: 18 };
  }

  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.loadFile('index.html');
  mainWindow.once('ready-to-show', () => mainWindow.show());
}

app.whenReady().then(createWindow);

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});

ipcMain.handle('open-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    message: 'Choose a folder of photos',
  });

  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('list-images', async (_event, folderPath) => {
  try {
    const entries = await fs.promises.readdir(folderPath, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .filter((entry) => IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
      .map((entry) => ({
        name: entry.name,
        path: path.join(folderPath, entry.name),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  } catch {
    return [];
  }
});

async function buildFolderTree(rootPath, maxDepth = 8) {
  async function walk(dirPath, depth) {
    const node = {
      name: path.basename(dirPath),
      path: dirPath,
      children: [],
    };

    if (depth >= maxDepth) return node;

    let entries = [];
    try {
      entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
    } catch {
      return node;
    }

    const dirs = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    for (const dirName of dirs) {
      const childPath = path.join(dirPath, dirName);
      node.children.push(await walk(childPath, depth + 1));
    }

    return node;
  }

  return walk(rootPath, 0);
}

ipcMain.handle('list-folder-tree', async (_event, rootPath) => {
  try {
    const stat = await fs.promises.stat(rootPath);
    if (!stat.isDirectory()) return null;
    return await buildFolderTree(rootPath);
  } catch {
    return null;
  }
});

ipcMain.handle('choose-selects-folder', async (_event, defaultPath) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    defaultPath,
    message: 'Choose where selected photos should be moved',
  });

  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('get-image-url', async (_event, filePath) => {
  try {
    const data = await fs.promises.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.bmp': 'image/bmp',
      '.tiff': 'image/tiff',
      '.tif': 'image/tiff',
      '.heic': 'image/heic',
      '.avif': 'image/avif',
    };
    const mime = mimeMap[ext] || 'image/jpeg';
    return `data:${mime};base64,${data.toString('base64')}`;
  } catch {
    return null;
  }
});

ipcMain.handle('delete-image', async (_event, filePath) => {
  try {
    await shell.trashItem(filePath);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

async function fileExists(filePath) {
  try {
    await fs.promises.access(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function nextDestinationPath(destinationPath, sourcePath) {
  const sourceExt = path.extname(sourcePath);
  const sourceFolderName = path.basename(path.dirname(sourcePath)) || 'photo';
  let index = 1;

  while (true) {
    const candidateName = `${sourceFolderName}_${index}${sourceExt}`;
    const candidatePath = path.join(destinationPath, candidateName);
    if (!(await fileExists(candidatePath))) return candidatePath;
    index += 1;
  }
}

ipcMain.handle('move-to-selects', async (_event, destinationPath, filePaths, mode = 'move') => {
  if (!destinationPath) return { success: false, error: 'No destination selected' };
  const normalizedMode = mode === 'copy' ? 'copy' : 'move';

  try {
    await fs.promises.mkdir(destinationPath, { recursive: true });

    const results = [];
    for (const sourcePath of filePaths) {
      const targetPath = await nextDestinationPath(destinationPath, sourcePath);
      try {
        if (normalizedMode === 'copy') {
          await fs.promises.copyFile(sourcePath, targetPath);
        } else {
          await fs.promises.rename(sourcePath, targetPath);
        }
        results.push({ src: sourcePath, dest: targetPath, success: true });
      } catch {
        if (normalizedMode === 'move') {
          try {
            await fs.promises.copyFile(sourcePath, targetPath);
            await fs.promises.unlink(sourcePath);
            results.push({ src: sourcePath, dest: targetPath, success: true });
          } catch (copyError) {
            results.push({ src: sourcePath, success: false, error: copyError.message });
          }
        } else {
          try {
            await fs.promises.copyFile(sourcePath, targetPath);
            results.push({ src: sourcePath, dest: targetPath, success: true });
          } catch (copyError) {
            results.push({ src: sourcePath, success: false, error: copyError.message });
          }
        }
      }
    }

    return { success: true, selectsDir: destinationPath, mode: normalizedMode, results };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
