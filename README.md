# Photo Viewer

A clean, keyboard-friendly desktop photo viewer built with Electron.

## Overview

Photo Viewer is a lightweight app for browsing image folders quickly, reviewing photos, and organizing selected shots into a separate destination folder. The UI is intentionally minimal while still supporting fast workflows for culling and file management.

## Features

- Browse images from any chosen folder
- Supported formats: JPG, JPEG, PNG, GIF, WEBP, HEIC, TIFF, TIF, BMP, AVIF
- Navigate images with keyboard arrows
- Select/unselect images for batch actions
- Batch **Move** or **Copy** selected images to a chosen destination
- Collision-safe renaming when destination filenames already exist
- Delete images to system Trash with confirmation
- Folder tree sidebar for navigating subfolders
- Persisted settings (sidebar state, destination folder, move/copy mode)
- Keyboard shortcuts for fast review workflow

## Keyboard Shortcuts

- `Cmd/Ctrl + O` - Open folder
- `Arrow Left/Up` - Previous image
- `Arrow Right/Down` - Next image
- `S` or `Space` - Toggle selection
- `Delete` / `Backspace` / `D` - Move current image to Trash
- `Cmd/Ctrl + Enter` - Move/Copy selected images
- `Esc` - Close open dialogs/menus

## Tech Stack

- Electron
- Node.js (CommonJS)
- Vanilla HTML, CSS, JavaScript
- electron-builder
- GitHub Actions (Windows build workflow)

## Project Structure

- `main.js` - Electron main process, IPC handlers, filesystem operations
- `preload.js` - Safe renderer bridge APIs
- `renderer.js` - UI logic, navigation, selection, toasts, confirmations
- `index.html` - App markup
- `styles.css` - App styling
- `build/` - App icons and packaging assets
- `.github/workflows/build-windows.yml` - CI workflow for Windows installer build

## Getting Started

### Prerequisites

- Node.js 18+ (Node 20 recommended)
- npm
- macOS or Windows

### Install

```bash
npm install
```

### Run in Development

```bash
npm start
```

## Build and Distribution

```bash
# macOS app directory output
npm run build:mac-app

# macOS distributable (dmg)
npm run dist:mac

# Windows NSIS installer
npm run dist:win
```

## CI

The repository includes a manually triggered GitHub Actions workflow:

- `Build Windows Installer` (`.github/workflows/build-windows.yml`)
- Installs dependencies
- Builds the Windows NSIS installer
- Uploads the generated `.exe` artifact

## Demo

Point the app to a folder, select where you would like to copy/move your photos and use keyboard arrows to navigate. press 's' to select and 'd' to delete. Once everything is selected click the button and voila everything is moved/copied to the folder in bulk!
<img width="1341" height="909" alt="Screenshot 2026-03-07 at 11 07 30 PM" src="https://github.com/user-attachments/assets/b909b9f8-be84-4e4e-ab69-94051e87ae6a" />
<img width="1314" height="893" alt="Screenshot 2026-03-07 at 11 20 01 PM" src="https://github.com/user-attachments/assets/da41a3ce-69ca-4f36-909a-ad0c12f7af21" />
<img width="1314" height="893" alt="Screenshot 2026-03-07 at 11 20 29 PM" src="https://github.com/user-attachments/assets/c35c2487-b806-4de9-8648-536b629a0396" />
<img width="1314" height="893" alt="Screenshot 2026-03-07 at 11 20 45 PM" src="https://github.com/user-attachments/assets/0d11df5a-ee59-4ce3-83ff-e27712872805" />





## Roadmap

- [ ] Add zoom/pan controls
- [ ] Add slideshow mode
- [ ] Add EXIF metadata panel
- [ ] Add drag-and-drop folder open
- [ ] Add optional thumbnail strip

## Notes

- Build outputs and icon assets are currently present in `dist/`, `build/`, and `assets/`.
- You may choose to keep them for release reproducibility or ignore generated outputs in `.gitignore` depending on your release process.

## License

ISC
