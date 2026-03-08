(() => {
  'use strict';

  let images = [];
  let currentIndex = 0;
  let selectedPaths = new Set();
  let currentRootFolder = null;
  let currentFolder = null;
  let folderTree = null;
  let sidebarCollapsed = localStorage.getItem('photoViewer.sidebarCollapsed') === '1';
  let selectsDestination = localStorage.getItem('photoViewer.selectsDestination') || '';
  let selectsActionMode = localStorage.getItem('photoViewer.selectsActionMode') === 'copy' ? 'copy' : 'move';
  let isLoading = false;
  let confirmResolver = null;
  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
  const primaryModifierLabel = isMac ? '⌘' : 'Ctrl';

  const imageCache = new Map();
  const CACHE_AHEAD = 2;
  const CACHE_BEHIND = 1;

  const $ = (sel) => document.querySelector(sel);
  const dom = {
    welcome: $('#welcome'), viewer: $('#viewer'), emptyState: $('#empty-state'),
    photo: $('#photo'), selectBadge: $('#select-badge'), hud: $('#hud'),
    sidebar: $('#sidebar'), folderTree: $('#folder-tree'), viewerMessage: $('#viewer-message'),
    imageCounter: $('#image-counter'), fileName: $('#file-name'), folderName: $('#folder-name'), btnFolderPicker: $('#btn-folder-picker'),
    selectsFolderLabel: $('#selects-folder-label'),
    actionModeMove: $('#action-mode-move'),
    actionModeCopy: $('#action-mode-copy'),
    settingsWrap: $('#settings-wrap'), settingsMenu: $('#settings-menu'), btnSettings: $('#btn-settings'),
    btnOpen: $('#btn-open'), btnOpenWelcome: $('#btn-open-welcome'), btnOpenEmpty: $('#btn-open-empty'),
    btnToggleSidebar: $('#btn-toggle-sidebar'), btnChooseSelectsFolder: $('#btn-choose-selects-folder'),
    btnSelect: $('#btn-select'), btnDelete: $('#btn-delete'), btnMoveSelects: $('#btn-move-selects'),
    moveCopyLabel: $('#move-copy-label'), selectCountTop: $('#select-count-top'), toast: $('#toast'),
    confirmOverlay: $('#confirm-overlay'), confirmMessage: $('#confirm-message'),
    confirmCancel: $('#confirm-cancel'), confirmOk: $('#confirm-ok'),
  };
  const expandedFolders = new Set();

  function showScreen(screen) {
    dom.welcome.classList.toggle('hidden', screen !== 'welcome');
    dom.viewer.classList.toggle('hidden', screen !== 'viewer');
    dom.emptyState.classList.toggle('hidden', screen !== 'empty');
    dom.hud.classList.toggle('hidden', screen !== 'viewer');
  }

  function hasPrimaryModifier(e) {
    return isMac ? e.metaKey : e.ctrlKey;
  }

  async function openFolder() {
    setSettingsMenuOpen(false);
    const root = await window.photoAPI.openFolder();
    if (!root) return;
    currentRootFolder = root;
    currentFolder = root;
    selectedPaths.clear();
    imageCache.clear();
    updateTopBarState();
    await loadImages();
  }

  async function loadImages() {
    images = await window.photoAPI.listImages(currentFolder);
    imageCache.clear();
    if (images.length === 0) {
      showScreen('viewer');
      dom.photo.classList.add('hidden');
      dom.selectBadge.classList.add('hidden');
      dom.viewerMessage.classList.remove('hidden');
      dom.viewerMessage.textContent = 'No supported images in this folder.';
      dom.imageCounter.textContent = '0 / 0';
      dom.fileName.textContent = '';
      updateSelectCount();
      return;
    }
    dom.photo.classList.remove('hidden');
    dom.viewerMessage.classList.add('hidden');
    currentIndex = 0;
    showScreen('viewer');
    await displayImage(currentIndex);
  }

  async function displayImage(index) {
    if (images.length === 0 || isLoading) return;
    isLoading = true;
    const img = images[index];
    dom.photo.classList.add('loading');

    let url = imageCache.get(img.path);
    if (!url) {
      url = await window.photoAPI.getImageUrl(img.path);
      if (url) imageCache.set(img.path, url);
    }

    if (url) {
      dom.photo.src = url;
      dom.photo.onload = () => dom.photo.classList.remove('loading');
    }

    dom.imageCounter.textContent = `${index + 1} / ${images.length}`;
    dom.fileName.textContent = img.name;
    updateSelectBadge();
    updateSelectButton();
    isLoading = false;
    preloadAdjacent(index);
  }

  async function preloadAdjacent(index) {
    if (images.length === 0) return;
    const toPreload = [];
    for (let i = 1; i <= CACHE_AHEAD; i += 1) {
      const nextIdx = (index + i) % images.length;
      if (!imageCache.has(images[nextIdx].path)) toPreload.push(images[nextIdx].path);
    }
    for (let i = 1; i <= CACHE_BEHIND; i += 1) {
      const prevIdx = (index - i + images.length) % images.length;
      if (!imageCache.has(images[prevIdx].path)) toPreload.push(images[prevIdx].path);
    }
    for (const p of toPreload) {
      const url = await window.photoAPI.getImageUrl(p);
      if (url) imageCache.set(p, url);
    }
  }

  function navigate(direction) {
    if (images.length === 0) return;
    currentIndex = (currentIndex + direction + images.length) % images.length;
    displayImage(currentIndex);
  }

  function toggleSelect() {
    if (images.length === 0) return;
    const filePath = images[currentIndex].path;
    if (selectedPaths.has(filePath)) { selectedPaths.delete(filePath); showToast('Removed from selection'); }
    else { selectedPaths.add(filePath); showToast('Added to selection'); }
    updateSelectBadge();
    updateSelectButton();
    updateSelectCount();
  }

  function updateSelectBadge() {
    if (images.length === 0) return;
    const selected = selectedPaths.has(images[currentIndex].path);
    dom.selectBadge.classList.toggle('hidden', !selected);
  }

  function updateSelectButton() {
    if (images.length === 0) return;
    const selected = selectedPaths.has(images[currentIndex].path);
    dom.btnSelect.classList.toggle('active', selected);
  }

  function updateSelectCount() {
    const count = selectedPaths.size;
    dom.selectCountTop.textContent = String(count);
    dom.btnMoveSelects.classList.toggle('hidden', count === 0);
    dom.moveCopyLabel.textContent = selectsActionMode === 'copy' ? 'Copy' : 'Move';
  }

  function updateActionModeTabs() {
    const isCopy = selectsActionMode === 'copy';
    dom.actionModeMove.classList.toggle('active', !isCopy);
    dom.actionModeCopy.classList.toggle('active', isCopy);
    dom.actionModeMove.setAttribute('aria-selected', !isCopy ? 'true' : 'false');
    dom.actionModeCopy.setAttribute('aria-selected', isCopy ? 'true' : 'false');
  }

  async function deleteCurrentImage() {
    if (images.length === 0) return;
    const img = images[currentIndex];
    const ok = await showConfirm(`Move "${img.name}" to Trash?`, 'danger');
    if (!ok) return;

    const result = await window.photoAPI.deleteImage(img.path);
    if (!result.success) { showToast(`Failed to delete: ${result.error || 'unknown error'}`); return; }

    selectedPaths.delete(img.path);
    imageCache.delete(img.path);
    images.splice(currentIndex, 1);
    updateSelectCount();

    if (images.length === 0) { showScreen('empty'); showToast('Moved to Trash'); return; }
    if (currentIndex >= images.length) currentIndex = images.length - 1;
    await displayImage(currentIndex);
    showToast('Moved to Trash');
  }

  async function moveToSelects() {
    if (!currentFolder || selectedPaths.size === 0) return;
    if (!selectsDestination) {
      const picked = await chooseSelectsFolder();
      if (!picked) return;
    }

    const count = selectedPaths.size;
    const actionWord = selectsActionMode === 'copy' ? 'Copy' : 'Move';
    const actionWordPast = selectsActionMode === 'copy' ? 'copied' : 'moved';
    const effectText = selectsActionMode === 'copy'
      ? 'Files will be copied into the selected folder and kept in the current folder.'
      : 'Files will be moved out of the current folder.';
    const ok = await showConfirm(
      `${actionWord} ${count} photo${count > 1 ? 's' : ''} to:\n${selectsDestination}\n\n${effectText}`,
      'default',
    );
    if (!ok) return;

    const result = await window.photoAPI.moveToSelects(selectsDestination, Array.from(selectedPaths), selectsActionMode);
    if (!result.success) { showToast(`${actionWord} failed: ${result.error || 'unknown error'}`); return; }

    const succeeded = new Set(result.results.filter((r) => r.success).map((r) => r.src));
    if (selectsActionMode === 'move') {
      images = images.filter((img) => !succeeded.has(img.path));
      for (const p of succeeded) { selectedPaths.delete(p); imageCache.delete(p); }
    } else {
      for (const p of succeeded) selectedPaths.delete(p);
    }

    updateSelectCount();
    if (images.length === 0) {
      dom.photo.classList.add('hidden');
      dom.selectBadge.classList.add('hidden');
      dom.viewerMessage.classList.remove('hidden');
      dom.viewerMessage.textContent = 'No supported images in this folder.';
      dom.imageCounter.textContent = '0 / 0';
      dom.fileName.textContent = '';
      showToast(`${succeeded.size} ${actionWordPast}`);
      return;
    }
    if (currentIndex >= images.length) currentIndex = images.length - 1;
    await displayImage(currentIndex);
    showToast(`${succeeded.size} ${actionWordPast}`);
  }

  function relativePath(fullPath) {
    if (!currentRootFolder) return fullPath;
    if (fullPath === currentRootFolder) return '.';
    return fullPath.startsWith(currentRootFolder) ? fullPath.slice(currentRootFolder.length + 1) : fullPath;
  }

  function baseName(fullPath) {
    const parts = fullPath.split(/[\\/]/);
    return parts[parts.length - 1] || fullPath;
  }

  function updateTopBarState() {
    const hasFolder = Boolean(currentRootFolder);
    dom.btnToggleSidebar.classList.add('hidden');
    dom.btnFolderPicker.classList.toggle('hidden', !hasFolder);
    dom.btnSettings.classList.toggle('hidden', !hasFolder);
    dom.btnChooseSelectsFolder.classList.toggle('hidden', !hasFolder);
    dom.selectsFolderLabel.classList.toggle('hidden', !hasFolder);
    dom.sidebar.classList.add('hidden');
    dom.viewer.classList.remove('sidebar-collapsed');

    if (!hasFolder) {
      dom.folderName.textContent = '';
      dom.selectsFolderLabel.textContent = '';
      setSettingsMenuOpen(false);
      return;
    }

    const displayFolder = relativePath(currentFolder);
    dom.folderName.textContent = displayFolder === '.' ? baseName(currentRootFolder) : displayFolder;
    dom.btnFolderPicker.title = currentFolder || '';
    const actionLabel = selectsActionMode === 'copy' ? 'Copy' : 'Move';
    dom.selectsFolderLabel.textContent = selectsDestination
      ? `${actionLabel} destination: ${selectsDestination}`
      : `${actionLabel} destination: not set`;
    dom.selectsFolderLabel.title = selectsDestination || `${actionLabel} destination not set`;
    updateActionModeTabs();
    dom.btnMoveSelects.title = `${actionLabel} selected (${primaryModifierLabel}+Enter)`;
  }

  function setSettingsMenuOpen(open) {
    dom.settingsMenu.classList.toggle('hidden', !open);
    dom.btnSettings.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function toggleSettingsMenu() {
    if (dom.btnSettings.classList.contains('hidden')) return;
    setSettingsMenuOpen(dom.settingsMenu.classList.contains('hidden'));
  }

  function expandAncestors(targetPath, node, parentChain = []) {
    if (!node) return false;
    if (node.path === targetPath) {
      parentChain.forEach((p) => expandedFolders.add(p));
      expandedFolders.add(node.path);
      return true;
    }
    for (const child of node.children || []) {
      if (expandAncestors(targetPath, child, [...parentChain, node.path])) return true;
    }
    return false;
  }

  function renderFolderTree() {
    dom.folderTree.innerHTML = '';
    if (!folderTree) return;

    const frag = document.createDocumentFragment();
    const stack = [{ node: folderTree, depth: 0 }];

    while (stack.length > 0) {
      const { node, depth } = stack.pop();
      const hasChildren = node.children && node.children.length > 0;
      const expanded = expandedFolders.has(node.path);

      const row = document.createElement('div');
      row.className = 'tree-row';
      row.style.setProperty('--depth', String(depth));
      row.style.paddingLeft = `${depth * 14}px`;

      const toggle = document.createElement('button');
      toggle.className = `tree-toggle ${hasChildren ? '' : 'empty'}`;
      toggle.textContent = hasChildren ? (expanded ? '▾' : '▸') : '·';
      if (hasChildren) {
        toggle.addEventListener('click', (e) => {
          e.stopPropagation();
          if (expandedFolders.has(node.path)) expandedFolders.delete(node.path);
          else expandedFolders.add(node.path);
          renderFolderTree();
        });
      }

      const label = document.createElement('button');
      label.className = 'tree-label';
      label.textContent = depth === 0 ? node.name : node.name;
      label.classList.toggle('active', node.path === currentFolder);
      label.addEventListener('click', () => selectFolder(node.path));

      row.appendChild(toggle);
      row.appendChild(label);
      frag.appendChild(row);

      if (hasChildren && expanded) {
        for (let i = node.children.length - 1; i >= 0; i -= 1) {
          stack.push({ node: node.children[i], depth: depth + 1 });
        }
      }
    }

    dom.folderTree.appendChild(frag);
  }

  async function refreshFolderTree() {
    if (!currentRootFolder) return;
    const tree = await window.photoAPI.listFolderTree(currentRootFolder);
    folderTree = tree;
    if (!folderTree) return;
    expandedFolders.clear();
    expandedFolders.add(folderTree.path);
    expandAncestors(currentFolder, folderTree);
    renderFolderTree();
    updateTopBarState();
  }

  async function selectFolder(folderPath) {
    if (folderPath === currentFolder) return;
    currentFolder = folderPath;
    selectedPaths.clear();
    updateSelectCount();
    expandAncestors(currentFolder, folderTree);
    renderFolderTree();
    updateTopBarState();
    await loadImages();
  }

  async function chooseSelectsFolder() {
    const chosen = await window.photoAPI.chooseSelectsFolder(selectsDestination || currentRootFolder || currentFolder);
    setSettingsMenuOpen(false);
    if (!chosen) return null;
    selectsDestination = chosen;
    localStorage.setItem('photoViewer.selectsDestination', selectsDestination);
    updateTopBarState();
    showToast('Selected destination updated');
    return chosen;
  }

  function setSelectsActionMode(mode) {
    selectsActionMode = mode === 'copy' ? 'copy' : 'move';
    localStorage.setItem('photoViewer.selectsActionMode', selectsActionMode);
    updateTopBarState();
    updateSelectCount();
  }

  function toggleSidebar() {
    sidebarCollapsed = !sidebarCollapsed;
    localStorage.setItem('photoViewer.sidebarCollapsed', sidebarCollapsed ? '1' : '0');
    dom.viewer.classList.toggle('sidebar-collapsed', sidebarCollapsed);
    dom.btnToggleSidebar.classList.toggle('collapsed', sidebarCollapsed);
    dom.btnToggleSidebar.title = sidebarCollapsed ? 'Show folders' : 'Hide folders';
    dom.btnToggleSidebar.setAttribute('aria-label', sidebarCollapsed ? 'Show folders' : 'Hide folders');
  }

  function showConfirm(message, style) {
    return new Promise((resolve) => {
      confirmResolver = resolve;
      dom.confirmMessage.textContent = message;
      dom.confirmOk.classList.remove('danger');
      if (style === 'danger') dom.confirmOk.classList.add('danger');
      dom.confirmOverlay.classList.remove('hidden');
      dom.confirmOk.focus();
    });
  }

  function resolveConfirm(value) {
    dom.confirmOverlay.classList.add('hidden');
    if (confirmResolver) { confirmResolver(value); confirmResolver = null; }
  }

  let toastTimeout;
  function showToast(message) {
    clearTimeout(toastTimeout);
    dom.toast.textContent = message;
    dom.toast.classList.remove('hidden');
    requestAnimationFrame(() => dom.toast.classList.add('show'));
    toastTimeout = setTimeout(() => {
      dom.toast.classList.remove('show');
      setTimeout(() => dom.toast.classList.add('hidden'), 220);
    }, 1700);
  }

  document.addEventListener('keydown', (e) => {
    if (!dom.confirmOverlay.classList.contains('hidden')) {
      if (e.key === 'Enter') { e.preventDefault(); resolveConfirm(true); }
      if (e.key === 'Escape') { e.preventDefault(); resolveConfirm(false); }
      return;
    }

    if (e.key === 'Escape' && !dom.settingsMenu.classList.contains('hidden')) {
      e.preventDefault();
      setSettingsMenuOpen(false);
      return;
    }

    if (hasPrimaryModifier(e) && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); openFolder(); return; }
    if (hasPrimaryModifier(e) && e.key === 'Enter') { e.preventDefault(); moveToSelects(); return; }

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); navigate(1); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); navigate(-1); return; }
    if (e.key === 's' || e.key === 'S' || e.key === ' ') { e.preventDefault(); toggleSelect(); return; }
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'd' || e.key === 'D') { e.preventDefault(); deleteCurrentImage(); }
  });

  dom.btnOpen.addEventListener('click', openFolder);
  dom.btnOpenWelcome.addEventListener('click', openFolder);
  dom.btnOpenEmpty.addEventListener('click', openFolder);
  dom.btnFolderPicker.addEventListener('click', openFolder);
  dom.btnToggleSidebar.addEventListener('click', toggleSidebar);
  dom.btnSettings.addEventListener('click', toggleSettingsMenu);
  dom.btnChooseSelectsFolder.addEventListener('click', chooseSelectsFolder);
  dom.btnSelect.addEventListener('click', toggleSelect);
  dom.btnDelete.addEventListener('click', deleteCurrentImage);
  dom.btnMoveSelects.addEventListener('click', moveToSelects);
  dom.actionModeMove.addEventListener('click', () => setSelectsActionMode('move'));
  dom.actionModeCopy.addEventListener('click', () => setSelectsActionMode('copy'));
  dom.confirmCancel.addEventListener('click', () => resolveConfirm(false));
  dom.confirmOk.addEventListener('click', () => resolveConfirm(true));
  dom.confirmOverlay.addEventListener('click', (e) => { if (e.target === dom.confirmOverlay) resolveConfirm(false); });
  document.addEventListener('click', (e) => {
    if (dom.settingsMenu.classList.contains('hidden')) return;
    if (!dom.settingsWrap.contains(e.target)) setSettingsMenuOpen(false);
  });

  updateTopBarState();
  showScreen('welcome');
})();
