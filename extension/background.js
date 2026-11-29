// Service worker: controls sound capture, site memory, keyboard shortcuts and the icon badge.
import { DEFAULT_AUDIO, cleanAudio, isNeutral, isRestrictedUrl, siteName } from './lib/settings.js';
import { getPrefs, getSite, removeSite, saveSite } from './lib/storage.js';
import { showOverlay } from './overlay.js';

let lastTask = Promise.resolve();

function runInOrder(task) {
  const result = lastTask.then(task);
  lastTask = result.catch(() => {});
  return result;
}

async function hasOffscreen() {
  const pages = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return pages.length > 0;
}

async function askOffscreen(type, data = {}) {
  const reply = await chrome.runtime.sendMessage({ target: 'offscreen', type, ...data });
  if (!reply?.ok) throw new Error(reply?.error || 'The audio module did not answer.');
  return reply;
}

async function listSessions() {
  if (!(await hasOffscreen())) return [];
  const reply = await askOffscreen('list');
  return reply.sessions;
}

async function findSession(tabId) {
  const sessions = await listSessions();
  return sessions.find((session) => session.tabId === tabId);
}

async function closeIfIdle() {
  if ((await hasOffscreen()) && (await listSessions()).length === 0) {
    await chrome.offscreen.closeDocument();
  }
}


async function updateBadge(tabId, audio) {
  let text = '';
  if (audio) text = audio.muted ? 'OFF' : String(audio.volume);
  try {
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#b45309' });
  } catch {}
}

async function getTab(tabId) {
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    throw new Error('The tab no longer exists.');
  }
}

function hostOf(tab) {
  return tab.incognito ? null : siteName(tab.url);
}

async function getState(tabId) {
  const tab = await getTab(tabId);
  const prefs = await getPrefs();
  const session = await findSession(tabId);
  const host = hostOf(tab);
  const saved = prefs.rememberSites ? await getSite(host) : null;
  return {
    prefs,
    host,
    saved: saved !== null,
    active: session !== undefined,
    restricted: isRestrictedUrl(tab.url),
    audio: cleanAudio(session?.audio || saved || DEFAULT_AUDIO, prefs.maxVolume)
  };
}

async function capture(tab, audio, limiter) {
  if (!(await hasOffscreen())) {
    await chrome.offscreen.createDocument({
      url: 'offscreen/offscreen.html',
      reasons: ['USER_MEDIA'],
      justification: 'Processing and boosting the tab sound with the Web Audio API.'
    });
  }
  try {
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    await askOffscreen('start', { tabId: tab.id, streamId, audio, limiter, title: tab.title || '' });
  } catch (error) {
    await closeIfIdle();
    console.warn('Capture failed:', error);
    if (error.message.includes('active stream')) {
      throw new Error('Another extension or program is already capturing this tab.');
    }
    throw new Error('The sound could not be captured. Reload the page, click the icon and try again.');
  }
}

async function applyAudio(tabId, requested, remember = true) {
  const tab = await getTab(tabId);
  if (isRestrictedUrl(tab.url)) {
    throw new Error('The sound of browser system pages cannot be changed.');
  }
  const prefs = await getPrefs();
  const audio = cleanAudio(requested, prefs.maxVolume);

  let active = (await findSession(tabId)) !== undefined;
  if (active) {
    await askOffscreen('update', { tabId, audio, limiter: prefs.limiter });
  } else if (!isNeutral(audio) || audio.muted) {
    // Capture the tab only if there is something to change.
    await capture(tab, audio, prefs.limiter);
    active = true;
  }

  if (remember && prefs.rememberSites) await saveSite(hostOf(tab), audio);
  await updateBadge(tabId, active ? audio : null);
  return { audio, active };
}

async function stop(tabId) {
  if (await hasOffscreen()) {
    await askOffscreen('stop', { tabId });
    await closeIfIdle();
  }
  await updateBadge(tabId, null);
}

async function reset(tabId) {
  const tab = await getTab(tabId);
  await stop(tabId);
  const host = hostOf(tab);
  if (host) await removeSite(host);
  return { audio: DEFAULT_AUDIO };
}

async function handle(message) {
  switch (message.type) {
    case 'getState':
      return getState(message.tabId);
    case 'apply':
      return applyAudio(message.tabId, message.audio);
    case 'reset':
      return reset(message.tabId);
    case 'stop':
      await stop(message.tabId);
      return {};
    case 'sessions':
      return { sessions: await listSessions() };
    case 'ended':
      await updateBadge(message.tabId, null);
      await closeIfIdle();
      return {};
    default:
      throw new Error('Unknown message: ' + message.type);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Accept messages only from the extension's own pages.
  if (sender.id !== chrome.runtime.id || message.target !== 'background') return false;
  runInOrder(() => handle(message))
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => sendResponse({ ok: false, error: error.message }));
  return true; // the answer comes later
});

async function showInPage(tabId, label, fill) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, func: showOverlay, args: [label, fill] });
  } catch {}
}

async function handleCommand(command, tab) {
  if (!tab) {
    [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  }
  if (!tab) return;
  const { audio, prefs } = await getState(tab.id);

  if (command === 'volume-up') {
    audio.volume += prefs.step;
    audio.muted = false;
  } else if (command === 'volume-down') {
    audio.volume -= prefs.step;
    audio.muted = false;
  } else if (command === 'toggle-mute') {
    audio.muted = !audio.muted;
  }

  let label;
  let fill = 0;
  try {
    const result = await applyAudio(tab.id, audio, command !== 'toggle-mute');
    label = result.audio.muted ? 'Muted' : `Volume: ${result.audio.volume}%`;
    if (!result.audio.muted) fill = result.audio.volume / prefs.maxVolume;
  } catch (error) {
    label = error.message;
  }
  if (prefs.showOverlay) await showInPage(tab.id, label, fill);
}

chrome.commands.onCommand.addListener((command, tab) => {
  runInOrder(() => handleCommand(command, tab));
});

chrome.tabs.onRemoved.addListener((tabId) => {
  runInOrder(() => stop(tabId));
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (!change.status) return;
  runInOrder(async () => {
    const session = await findSession(tabId);
    if (session) await updateBadge(tabId, session.audio);
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync' || !changes.prefs) return;
  runInOrder(async () => {
    const sessions = await listSessions();
    for (const session of sessions) {
      await applyAudio(session.tabId, session.audio, false);
    }
  });
});
