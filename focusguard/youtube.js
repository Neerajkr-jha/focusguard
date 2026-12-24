// FocusGuard on YouTube. Active only while a FocusGuard session exists:
//   - Shorts are hidden and /shorts/ links go back to the YouTube home page.
//   - If a video is locked, every other video is blocked (clicks, Shift+N/P, autoplay, end cards, recommendations).
(() => {
  'use strict';
  if (window.__fgYT) return;
  window.__fgYT = true;

  let session = null, videoTime = 0, observer = null, scanTimer = null, lastSave = 0, toastTimer = null;

  const SHORTS = [
    'ytd-reel-shelf-renderer', 'ytd-rich-shelf-renderer[is-shorts]',
    'ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts])', 'ytd-rich-section-renderer:has(ytd-reel-shelf-renderer)',
    'ytd-rich-item-renderer:has(a[href^="/shorts/"])', 'ytd-video-renderer:has(a[href^="/shorts/"])',
    'ytd-grid-video-renderer:has(a[href^="/shorts/"])', 'ytd-compact-video-renderer:has(a[href^="/shorts/"])',
    'yt-lockup-view-model:has(a[href^="/shorts/"])', 'ytm-shorts-lockup-view-model', 'ytm-shorts-lockup-view-model-v2',
    'grid-shelf-view-model:has(ytm-shorts-lockup-view-model)',
    'ytd-video-renderer:has(ytd-thumbnail-overlay-time-status-renderer[overlay-style="SHORTS"])',
    'ytd-guide-entry-renderer:has(a[title="Shorts"])', 'ytd-guide-entry-renderer:has(a[href^="/shorts"])',
    'ytd-mini-guide-entry-renderer[aria-label="Shorts"]', 'yt-tab-shape[tab-title="Shorts"]', '[data-fg-shorts]'
  ];
  const LOCKED = [
    '#related', 'ytd-watch-next-secondary-results-renderer', '.ytp-endscreen-content', '.ytp-ce-element', '.ytp-suggested-action',
    '.ytp-autonav-endscreen-countdown-overlay', 'ytd-playlist-panel-renderer', '.ytp-next-button', '.ytp-prev-button'
  ];
  const TITLES = ['ytd-rich-section-renderer #rich-shelf-header #title', 'ytd-shelf-renderer #title-container #title', 'ytd-reel-shelf-renderer #title'];

  const style = document.createElement('style');
  (document.head || document.documentElement).appendChild(style);

  // ---- small UI (shadow DOM so YouTube's CSS can't touch it)
  const host = document.createElement('div');
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>.t,.b{position:fixed;background:#14213d;color:#fff;border-left:5px solid #ffe45c;border-radius:4px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35);padding:8px 12px}.t{bottom:22px;left:50%;transform:translateX(-50%);max-width:90vw}.b{left:14px;bottom:14px;font-size:12.5px}[hidden]{display:none}</style><div class="b" hidden>Video locked · FocusGuard is on</div><div class="t" role="status" hidden></div>';
  const badge = root.querySelector('.b'), toastEl = root.querySelector('.t');
  function mount() { if (!host.isConnected) document.documentElement.appendChild(host); }
  function toast(text) {
    mount(); toastEl.textContent = text; toastEl.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 4000);
  }

  // ---- Shorts: CSS does nearly everything; one debounced observer handles shelves that are only recognisable by their title
  function scan() {
    scanTimer = null;
    for (const sel of TITLES) {
      document.querySelectorAll(sel).forEach((t) => {
        if (t.textContent.trim().toLowerCase() !== 'shorts') return;
        const c = t.closest('ytd-rich-section-renderer, ytd-shelf-renderer, ytd-reel-shelf-renderer');
        if (c) c.setAttribute('data-fg-shorts', '1');
      });
    }
  }
  const queueScan = () => { if (!scanTimer) scanTimer = setTimeout(scan, 400); };
  function startObserver() {
    if (observer) return;
    observer = new MutationObserver(queueScan);
    const go = () => { if (observer) { observer.observe(document.body, { childList: true, subtree: true }); queueScan(); } };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go, { once: true });
  }
  function stopObserver() { if (observer) { observer.disconnect(); observer = null; } clearTimeout(scanTimer); scanTimer = null; }

  // ---- video lock
  const vid = () => (location.pathname === '/watch' ? new URLSearchParams(location.search).get('v') : null);
  const lockUrl = () => `https://www.youtube.com/watch?v=${session.videoId}${videoTime > 5 ? `&t=${videoTime}s` : ''}`;
  const isOther = (u) => (u.pathname === '/watch' && u.searchParams.get('v') !== session.videoId) || u.pathname.startsWith('/shorts');

  function backToVideo() {
    const now = Date.now();
    let log = [];
    try { log = JSON.parse(sessionStorage.getItem('fg-redir') || '[]').filter((t) => now - t < 10000); } catch { /* ignore */ }
    if (log.length >= 4) return; // loop guard
    log.push(now);
    try { sessionStorage.setItem('fg-redir', JSON.stringify(log)); } catch { /* ignore */ }
    location.replace(lockUrl());
  }
  function autoplayOff() {
    const off = () => { const b = document.querySelector('.ytp-autonav-toggle-button'); if (b && b.getAttribute('aria-checked') === 'true') b.click(); };
    [300, 1500, 4000].forEach((d) => setTimeout(off, d)); // the player mounts late
  }

  function onRoute() {
    let css = '';
    if (session) css += SHORTS.join(',') + '{display:none!important}\n';
    if (session && session.videoId) css += LOCKED.join(',') + '{display:none!important}\n';
    style.textContent = css;
    if (session) startObserver(); else stopObserver();

    badge.hidden = !(session && session.videoId);
    if (session) { mount(); }
    else {
      clearTimeout(toastTimer); toastTimer = null;
      toastEl.hidden = true; toastEl.textContent = '';
      host.remove();
      return;
    }
    if (location.pathname.startsWith('/shorts')) { location.replace('https://www.youtube.com/'); return; }
    if (session.videoId) {
      if (location.pathname === '/watch' && vid() !== session.videoId) backToVideo();
      else if (vid() === session.videoId) autoplayOff();
    }
  }

  document.addEventListener('click', (e) => {
    if (!session || !session.videoId) return;
    const a = e.composedPath().find((n) => n instanceof HTMLAnchorElement && n.href);
    if (!a) return;
    let u;
    try { u = new URL(a.href, location.href); } catch { return; }
    if (u.origin !== location.origin || !isOther(u)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    toast('Another video is blocked while FocusGuard is on. Stop it from the toolbar icon to switch.');
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!session || !session.videoId) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.shiftKey && (e.key === 'N' || e.key === 'P')) { e.preventDefault(); e.stopImmediatePropagation(); } // next / previous shortcuts
  }, true);

  // Remember where you were so a redirect resumes there. Pause, seek and speed are never touched.
  document.addEventListener('timeupdate', (e) => {
    if (!session || !session.videoId || !(e.target instanceof HTMLVideoElement) || vid() !== session.videoId) return;
    if (document.querySelector('.html5-video-player.ad-showing')) return;
    const now = Date.now();
    if (now - lastSave < 5000) return;
    lastSave = now;
    try { chrome.storage.local.set({ videoTime: Math.floor(e.target.currentTime) }); } catch { /* ignore */ }
  }, true);
  document.addEventListener('ended', (e) => {
    if (!session || !session.videoId || !(e.target instanceof HTMLVideoElement)) return;
    try { chrome.storage.local.set({ videoTime: 0 }); e.target.pause(); } catch { /* ignore */ }
  }, true);

  document.addEventListener('yt-navigate-finish', onRoute); // YouTube is a single-page app
  document.addEventListener('yt-page-data-updated', onRoute);
  window.addEventListener('popstate', onRoute);

  try {
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local') return;
      if (ch.videoTime) videoTime = ch.videoTime.newValue || 0;
      if (ch.session) { session = ch.session.newValue || null; onRoute(); }
    });
    chrome.storage.local.get(['session', 'videoTime'], (r) => { session = r.session || null; videoTime = r.videoTime || 0; onRoute(); });
  } catch { /* extension was reloaded: this copy is orphaned */ }
})();
