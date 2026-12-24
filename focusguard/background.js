// FocusGuard (simple). One session at a time, tied to one tab.
// State (chrome.storage.local):
//   session = { tabId, host, elapsedMs, runningSince|null, lastSeen, videoId|null }
//   last    = { host, ms, endedAt }   (the previous site's used time)
// The timer uses timestamps, not intervals: it runs only while the session tab is the active tab of the
// focused Chrome window. Every event funnels into reconcile(), which is idempotent, so nothing double-counts.

const local = chrome.storage.local;
const STALE_MS = 3 * 60 * 1000; // no heartbeat for this long = computer slept / browser died
const ICON = 'icons/icon128.png';

let chain = Promise.resolve();
const serial = (fn) => { const run = chain.then(fn); chain = run.catch(() => {}); return run; };

const hostOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
const ytVideoId = (url) => { try { const u = new URL(url); return u.hostname === 'www.youtube.com' && u.pathname === '/watch' ? u.searchParams.get('v') : null; } catch { return null; } };
const clock = (ms) => {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x)}` : `${m}:${p(x)}`;
};

// ---------------------------------------------------------------- session lifecycle

async function start(tabId) {
  warnedTabId = null; warnedWindowId = null;
  let tab;
  try { tab = await chrome.tabs.get(tabId); } catch { return { ok: false, error: 'That tab is gone.' }; }
  const host = hostOf(tab.url);
  if (!host) return { ok: false, error: 'Open a regular website (http or https) first.' };
  await finish(Date.now()); // an earlier session ends here and becomes "last site"
  const now = Date.now();
  await local.set({
    session: { tabId, host, elapsedMs: 0, runningSince: now, lastSeen: now, videoId: ytVideoId(tab.url) },
    videoTime: 0
  });
  chrome.alarms.create('tick', { periodInMinutes: 0.5 });
  return { ok: true };
}

/** Ends the session and remembers its time as the "last site". */
async function finish(now, atLastSeen = false) {
  warnedTabId = null; warnedWindowId = null;
  const { session: s } = await local.get('session');
  if (!s) { await clearWarnings(); return; }
  let ms = s.elapsedMs;
  if (s.runningSince) {
    const end = atLastSeen || now - s.lastSeen > STALE_MS ? s.lastSeen : now;
    ms += Math.max(0, end - s.runningSince);
  }
  await local.set({ last: { host: s.host, ms, endedAt: now } });
  await local.remove(['session', 'videoTime']);
  await clearWarnings();
  chrome.alarms.clear('tick');
}

// Track the currently warned-away tab so every switch while paused is handled,
// including switches between distraction tabs and between Chrome windows.
let warnedTabId = null;
let warnedWindowId = null;

async function reconcile() {
  const now = Date.now();
  const { session } = await local.get('session');
  if (!session) { warnedTabId = null; warnedWindowId = null; return; }
  const s = { ...session };

  if (s.runningSince && now - s.lastSeen > STALE_MS) {
    s.elapsedMs += Math.max(0, s.lastSeen - s.runningSince);
    s.runningSince = null;
  }

  let tab = null;
  try { tab = await chrome.tabs.get(s.tabId); } catch { /* tab was closed */ }
  if (!tab) { warnedTabId = null; warnedWindowId = null; return finish(now); }

  const win = await chrome.windows.getLastFocused().catch(() => null);
  const onIt = !!(win && win.focused && win.state !== 'minimized' &&
    win.id === tab.windowId && tab.active);
  const host = hostOf(tab.url);
  if (host) s.host = host;

  if (onIt) {
    if (!s.runningSince) s.runningSince = now;
    s.lastSeen = now;
    warnedTabId = null;
    warnedWindowId = null;
  } else {
    if (s.runningSince) {
      s.elapsedMs += Math.max(0, now - s.runningSince);
      s.runningSince = null;
    }

    // Warn on every newly selected tab while FocusGuard remains enabled,
    // not only on the first tab visited after leaving the focused session tab.
    if (win && win.focused && win.state !== 'minimized') {
      const [other] = await chrome.tabs.query({ active: true, windowId: win.id });
      if (other && other.id !== s.tabId &&
          (other.id !== warnedTabId || win.id !== warnedWindowId)) {
        warnedTabId = other.id;
        warnedWindowId = win.id;
        await alertLeft(s, other);
      }
    }
  }
  await local.set({ session: s });
}

// ---------------------------------------------------------------- tab-change alert

async function showBanner(host, time, sessionTabId) { // runs inside the page you switched to
  // A tab switch can race with Stop. Never create a banner after the session has ended.
  try {
    const { session } = await chrome.storage.local.get('session');
    if (!session || session.tabId !== sessionTabId) return;
  } catch { return; }
  const ID = 'focusguard-left-banner';
  const old = document.getElementById(ID);
  if (old) old.remove();
  const el = document.createElement('div');
  el.id = ID;
  el.style.cssText = 'all:initial!important;position:fixed!important;top:0!important;left:0!important;right:0!important;z-index:2147483647!important;display:flex!important;justify-content:center!important;pointer-events:none!important;';
  const root = el.attachShadow({ mode: 'open' });
  const css = document.createElement('style');
  css.textContent = '.b{margin:12px;pointer-events:auto;display:flex;gap:12px;align-items:center;flex-wrap:wrap;background:#14213d;color:#fff;border-left:6px solid #ffe45c;border-radius:4px;padding:10px 14px;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)}button{font:600 13px system-ui,sans-serif;padding:6px 12px;border-radius:3px;border:1.5px solid #8a94ad;background:transparent;color:#fff;cursor:pointer}button.p{background:#ffe45c;border-color:#ffe45c;color:#14213d}button:focus-visible{outline:3px solid #6d8cff;outline-offset:2px}';
  const box = document.createElement('div');
  box.className = 'b';
  box.setAttribute('role', 'alert');
  const msg = document.createElement('span');
  msg.textContent = `FOCUS INTERRUPTED: You left ${host}. Timer paused at ${time}. Return to your focus tab to continue.`;
  const back = document.createElement('button');
  back.className = 'p';
  back.textContent = 'Go back';
  back.onclick = () => { try { chrome.runtime.sendMessage({ type: 'goBack' }); } catch (e) { /* ignore */ } el.remove(); };
  const dismiss = document.createElement('button');
  dismiss.textContent = 'Dismiss';
  dismiss.onclick = () => el.remove();
  box.append(msg, back, dismiss);
  root.append(css, box);
  (document.documentElement || document).appendChild(el);
  setTimeout(() => el.remove(), 30000);
}

async function clearWarnings() {
  try { await chrome.notifications.clear('left'); } catch {}
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] }).catch(() => []);
  await Promise.all(tabs.map(t => chrome.scripting.executeScript({
    target: { tabId: t.id },
    func: () => { document.getElementById('focusguard-left-banner')?.remove(); document.querySelectorAll('[data-focusguard-warning]').forEach((n) => n.remove()); }
  }).catch(() => {})));
}

async function alertLeft(s, tab) {
  // This is awaited by reconcile() inside the serial queue. That guarantees Stop
  // runs after any in-flight warning injection and then removes every banner.
  const current = (await local.get('session')).session;
  if (!current || current.tabId !== s.tabId || !tab || tab.id === s.tabId) return;
  try {
    await chrome.notifications.create('left', {
      type: 'basic', iconUrl: ICON, priority: 2,
      title: `FocusGuard: Return to ${s.host}`,
      message: `Focus timer paused at ${clock(s.elapsedMs)}. Select Go back to resume.`
    });
  } catch {}
  const latest = (await local.get('session')).session;
  if (!latest || latest.tabId !== s.tabId) { await clearWarnings(); return; }
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: showBanner, args: [s.host, clock(s.elapsedMs), s.tabId] }).catch(() => {}); // restricted pages cannot accept banners
}

async function goBack() {
  const { session: s } = await local.get('session');
  if (!s) return { ok: false };
  try {
    const tab = await chrome.tabs.update(s.tabId, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } catch { return { ok: false }; }
  return { ok: true };
}

// ---------------------------------------------------------------- YouTube: Shorts and "no other video"

const lockUrl = (id, t) => `https://www.youtube.com/watch?v=${id}${t > 5 ? `&t=${t}s` : ''}`;
const redirectLog = new Map();
const tooMany = (tabId) => {
  const now = Date.now();
  const log = (redirectLog.get(tabId) || []).filter((t) => now - t < 8000);
  log.push(now);
  redirectLog.set(tabId, log);
  return log.length > 4; // loop guard
};

async function onYouTubeNav(d) {
  if (d.frameId !== 0) return;
  let u;
  try { u = new URL(d.url); } catch { return; }
  const data = await local.get(['session', 'videoTime']);
  const s = data.session;
  if (!s) return;

  if (u.pathname.startsWith('/shorts')) {
    const latest = (await local.get('session')).session;
    if (latest && latest.tabId === s.tabId) chrome.tabs.update(d.tabId, { url: 'https://www.youtube.com/' }).catch(() => {});
    return;
  }
  if (u.pathname !== '/watch') return;
  const v = u.searchParams.get('v');
  if (!v) return;

  if (!s.videoId) {
    // Session started on YouTube but not on a video yet: the first video you open becomes the only one allowed.
    if (d.tabId === s.tabId || s.host === 'youtube.com') {
      await serial(async () => {
        const cur = (await local.get('session')).session;
        if (cur && !cur.videoId) await local.set({ session: { ...cur, videoId: v }, videoTime: 0 });
      });
    }
    return;
  }
  if (v !== s.videoId && !tooMany(d.tabId)) {
    const latest = (await local.get('session')).session;
    if (latest && latest.tabId === s.tabId && latest.videoId === s.videoId) {
      chrome.tabs.update(d.tabId, { url: lockUrl(s.videoId, data.videoTime || 0) }).catch(() => {});
    }
  }
}
const ytFilter = { url: [{ hostEquals: 'www.youtube.com' }] };
chrome.webNavigation.onBeforeNavigate.addListener(onYouTubeNav, ytFilter);
chrome.webNavigation.onHistoryStateUpdated.addListener(onYouTubeNav, ytFilter);

// ---------------------------------------------------------------- wiring

const tick = () => serial(reconcile).catch((e) => console.warn('FocusGuard', e));

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const run = async () => {
    switch (msg && msg.type) {
      case 'start': return serial(() => start(msg.tabId));
      case 'stop': return serial(async () => { await finish(Date.now()); return { ok: true }; });
      case 'goBack': return serial(goBack);
      default: return { ok: false };
    }
  };
  run().then(sendResponse).catch((e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
  return true;
});

chrome.tabs.onActivated.addListener(tick);
chrome.tabs.onRemoved.addListener(tick);
chrome.tabs.onUpdated.addListener((id, info) => { if (info.url || info.status) tick(); });
chrome.windows.onFocusChanged.addListener(tick);
chrome.alarms.onAlarm.addListener(tick);
chrome.notifications.onClicked.addListener((id) => { if (id === 'left') serial(goBack); });
chrome.runtime.onStartup.addListener(() => serial(() => finish(Date.now(), true))); // tab ids don't survive a restart

chrome.runtime.onInstalled.addListener(async () => {
  // Make the YouTube script work in YouTube tabs that were already open.
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  for (const t of tabs) chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['youtube.js'] }).catch(() => {});
});
