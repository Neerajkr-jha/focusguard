const view = document.getElementById('view');
const send = (m) => chrome.runtime.sendMessage(m);
let tab = null, session = null, last = null;

const pad = (n) => String(n).padStart(2, '0');
function clock(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
function words(ms) {
  const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${pad(s % 60)}s` : `${s}s`;
}
const hostOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
const elapsed = () => session.elapsedMs + (session.runningSince ? Math.max(0, Date.now() - session.runningSince) : 0);

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return e;
}

async function act(msg, errBox) {
  const res = await send(msg);
  if (res && !res.ok && res.error) errBox.textContent = res.error;
}

function render() {
  const here = tab ? hostOf(tab.url) : '';
  const err = h('p', { class: 'err', role: 'alert' });
  const what = h('ul', {},
    h('li', {}, 'The timer runs only while you are on this tab.'),
    h('li', {}, 'You get an alert if you switch to another tab.'),
    h('li', {}, 'YouTube Shorts and other videos are blocked.'));

  if (!session) {
    const kids = [];
    if (last) kids.push(h('div', { class: 'card' }, h('div', { class: 'label' }, 'Last site you used it on'), h('div', { class: 'site' }, last.host), h('div', { class: 'time small' }, words(last.ms)),
      h('div', { class: 'label' }, 'Ended ' + new Date(last.endedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))));
    kids.push(here ? h('button', { class: 'primary', onclick: () => act({ type: 'start', tabId: tab.id }, err) }, `Turn on for ${here}`) : h('p', { class: 'muted' }, 'Open a regular website to turn FocusGuard on.'), err, what);
    view.replaceChildren(...kids);
    return;
  }

  const mine = tab && tab.id === session.tabId;
  const running = mine && !!session.runningSince;
  const status = !mine ? 'You’re not on your focus tab.'
    : !running && session.elapsedMs > 0 ? 'Close this popup to resume focusing.'
    : 'Close this popup to start focusing.';
  const card = h('div', { class: 'card ' + (running ? 'on' : 'paused') },
    h('div', { class: 'label' }, running ? 'Timer running' : 'Timer paused'),
    h('div', { class: 'site' }, session.host),
    h('div', { class: 'time', id: 'time', role: 'timer' }, clock(elapsed())),
    h('div', { class: 'state' }, status));
  if (mine) {
    view.replaceChildren(card, h('button', { class: 'danger wide', onclick: () => act({ type: 'stop' }, err) }, 'Turn off'), err);
  } else {
    const actions = h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: () => { send({ type: 'goBack' }); window.close(); } }, 'Return to focus tab'));
    if (here) actions.append(h('button', { onclick: () => act({ type: 'start', tabId: tab.id }, err) }, `Start new session on ${here}`));
    actions.append(h('button', { class: 'danger', onclick: () => act({ type: 'stop' }, err) }, 'Turn off'));
    view.replaceChildren(card, actions, err);
  }
}

async function load() {
  const d = await chrome.storage.local.get(['session', 'last']);
  session = d.session || null; last = d.last || null;
}
(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local' || (!changes.session && !changes.last)) return;
    await load();
    render();
  });
  await load();
  render();
  setInterval(() => { const t = document.getElementById('time'); if (t && session) t.textContent = clock(elapsed()); }, 1000);
})();
