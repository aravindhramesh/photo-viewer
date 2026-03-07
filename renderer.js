(() => {
  'use strict';

  let images = [];
  let currentIndex = 0;
  let selectedPaths = new Set();
  let currentFolder = null;
  let isLoading = false;
  let confirmResolver = null;

  const imageCache = new Map();
  const CACHE_AHEAD = 2;
  const CACHE_BEHIND = 1;

  const $ = (sel) => document.querySelector(sel);
  const dom = {
    welcome: $('#welcome'), viewer: $('#viewer'), emptyState: $('#empty-state'),
    photo: $('#photo'), selectBadge: $('#select-badge'), hud: $('#hud'),
    imageCounter: $('#image-counter'), fileName: $('#file-name'), folderName: $('#folder-name'),
    btnOpen: $('#btn-open'), btnOpenWelcome: $('#btn-open-welcome'), btnOpenEmpty: $('#btn-open-empty'),
    btnSelect: $('#btn-select'), btnDelete: $('#btn-delete'), btnMoveSelects: $('#btn-move-selects'),
    selectCountTop: $('#select-count-top'), toast: $('#toast'),
    confirmOverlay: $('#confirm-overlay'), confirmMessage: $('#confirm-message'),
    confirmCancel: $('#confirm-cancel'), confirmOk: $('#confirm-ok'),
  };

  function showScreen(screen) {
    dom.welcome.classList.toggle('hidden', screen !== 'welcome');
    dom.viewer.classList.toggle('hidden', screen !== 'viewer');
    dom.emptyState.classList.toggle('hidden', screen !== 'empty');
    dom.hud.classList.toggle('hidden', screen !== 'viewer');
  }

  async function openFolder() {
    const folder = await window.photoAPI.openFolder();
    if (!folder) return;
    currentFolder = folder;
    dom.folderName.textContent = folder.split('/').pop();
    selectedPaths.clear();
    updateSelectCount();
    await loadImages();
  }

  async function loadImages() {
    images = await window.photoAPI.listImages(currentFolder);
    imageCache.clear();
    if (images.length === 0) { showScreen('empty'); return; }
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
    const count = selectedPaths.size;
    const ok = await showConfirm(`Move ${count} photo${count > 1 ? 's' : ''} to the "selects" folder?\n\nThey will be moved from the current folder into a "selects/" subfolder.`, 'default');
    if (!ok) return;

    const result = await window.photoAPI.moveToSelects(currentFolder, Array.from(selectedPaths));
    if (!result.success) { showToast(`Move failed: ${result.error || 'unknown error'}`); return; }

    const moved = new Set(result.results.filter((r) => r.success).map((r) => r.src));
    images = images.filter((img) => !moved.has(img.path));
    for (const p of moved) { selectedPaths.delete(p); imageCache.delete(p); }

    updateSelectCount();
    if (images.length === 0) { showScreen('empty'); showToast(`${moved.size} moved to selects/`); return; }
    if (currentIndex >= images.length) currentIndex = images.length - 1;
    await displayImage(currentIndex);
    showToast(`${moved.size} moved to selects/`);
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

    if (e.metaKey && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); openFolder(); return; }
    if (e.metaKey && e.key === 'Enter') { e.preventDefault(); moveToSelects(); return; }

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); navigate(1); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); navigate(-1); return; }
    if (e.key === 's' || e.key === 'S' || e.key === ' ') { e.preventDefault(); toggleSelect(); return; }
    if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); deleteCurrentImage(); }
  });

  dom.btnOpen.addEventListener('click', openFolder);
  dom.btnOpenWelcome.addEventListener('click', openFolder);
  dom.btnOpenEmpty.addEventListener('click', openFolder);
  dom.btnSelect.addEventListener('click', toggleSelect);
  dom.btnDelete.addEventListener('click', deleteCurrentImage);
  dom.btnMoveSelects.addEventListener('click', moveToSelects);
  dom.confirmCancel.addEventListener('click', () => resolveConfirm(false));
  dom.confirmOk.addEventListener('click', () => resolveConfirm(true));
  dom.confirmOverlay.addEventListener('click', (e) => { if (e.target === dom.confirmOverlay) resolveConfirm(false); });

  showScreen('welcome');
})();
