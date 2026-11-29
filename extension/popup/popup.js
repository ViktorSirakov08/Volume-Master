import { DEFAULT_AUDIO, cleanAudio } from '../lib/settings.js';

const $ = (id) => document.getElementById(id);

let tabId = null;
let audio = { ...DEFAULT_AUDIO };
let maxVolume = 600;

async function send(type, data = {}) {
  try {
    return await chrome.runtime.sendMessage({ target: 'background', type, ...data });
  } catch {
    return { ok: false, error: 'The extension is not responding. Close and reopen this window.' };
  }
}

function showError(text) {
  $('message').textContent = text;
  $('message').hidden = text === '';
}

function render() {
  $('volume').value = audio.volume;
  $('volume-number').value = audio.volume;
  $('volume-number').removeAttribute('aria-invalid');
  $('bass').value = audio.bass;
  $('bass-out').textContent = `+${audio.bass} dB`;
  $('voice').value = audio.voice;
  $('voice-out').textContent = `+${audio.voice} dB`;
  $('mono').checked = audio.mono;
  $('mute').setAttribute('aria-pressed', audio.muted);
  $('mute').textContent = audio.muted ? 'Unmute' : 'Mute';
  $('warning').hidden = audio.volume <= 300 || audio.muted;
}

async function change(newValues) {
  audio = cleanAudio({ ...audio, ...newValues }, maxVolume);
  render();
  const reply = await send('apply', { tabId, audio });
  showError(reply.ok ? '' : reply.error);
  if (reply.ok) {
    $('status').textContent = reply.active ? 'The booster is active in this tab.' : '';
  }
  await refreshTabs();
}

function onNumberTyped() {
  const text = $('volume-number').value.trim().replace('%', '');
  const number = Number(text);
  if (text === '' || !Number.isInteger(number) || number < 0 || number > maxVolume) {
    $('volume-number').setAttribute('aria-invalid', 'true');
    showError(`Enter a whole number from 0 to ${maxVolume}.`);
    return;
  }
  change({ volume: number, muted: false });
}

async function onReset() {
  const reply = await send('reset', { tabId });
  if (!reply.ok) {
    showError(reply.error);
    return;
  }
  showError('');
  audio = { ...reply.audio };
  render();
  $('status').textContent = 'Settings have been reset.';
  await refreshTabs();
}

async function openTab(tab) {
  try {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
    window.close();
  } catch {
    showError('The tab no longer exists.');
  }
}

async function stopTab(id) {
  const reply = await send('stop', { tabId: id });
  if (!reply.ok) {
    showError(reply.error);
    return;
  }
  if (id === tabId) {
    audio = { ...DEFAULT_AUDIO };
    render();
    $('status').textContent = '';
  }
  await refreshTabs();
}

function createRow(tab, session) {
  const name = tab.title || session?.title || 'Tab with sound';
  const row = document.createElement('li');

  const open = document.createElement('button');
  open.className = 'go';
  open.textContent = tab.id === tabId ? `● ${name}` : name;
  open.title = `Open: ${name}`;
  open.addEventListener('click', () => openTab(tab));
  row.append(open);

  if (session) {
    const level = document.createElement('span');
    level.className = 'level';
    level.textContent = session.audio.muted ? 'muted' : `${session.audio.volume}%`;

    const close = document.createElement('button');
    close.textContent = '✕';
    close.title = 'Stop boosting this tab';
    close.setAttribute('aria-label', close.title);
    close.addEventListener('click', () => stopTab(tab.id));
    row.append(level, close);
  }
  return row;
}

async function refreshTabs() {
  const reply = await send('sessions');
  const sessions = reply.sessions || [];
  const allTabs = await chrome.tabs.query({});

  const rows = [];
  for (const tab of allTabs) {
    const session = sessions.find((s) => s.tabId === tab.id);
    if (tab.audible || session) rows.push(createRow(tab, session));
  }

  if (rows.length === 0) {
    const row = document.createElement('li');
    row.className = 'empty';
    row.textContent = 'No tab is playing sound right now.';
    rows.push(row);
  }
  $('tab-list').replaceChildren(...rows);
  $('grant-tabs').hidden = await chrome.permissions.contains({ permissions: ['tabs'] });
}

function addListeners() {
  $('volume').addEventListener('input', () => change({ volume: $('volume').value, muted: false }));
  $('bass').addEventListener('input', () => change({ bass: $('bass').value }));
  $('voice').addEventListener('input', () => change({ voice: $('voice').value }));
  $('mono').addEventListener('change', () => change({ mono: $('mono').checked }));
  $('mute').addEventListener('click', () => change({ muted: !audio.muted }));
  $('volume-number').addEventListener('change', onNumberTyped);
  $('volume-number').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      showError('');
      render();
    }
  });
  $('reset').addEventListener('click', onReset);
  $('open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('grant-tabs').addEventListener('click', async () => {
    await chrome.permissions.request({ permissions: ['tabs'] });
    await refreshTabs();
  });

  for (const button of $('presets').children) {
    button.addEventListener('click', () => change({ volume: button.dataset.volume, muted: false }));
  }
}

async function init() {
  addListeners();

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    showError('There is no active tab.');
    return;
  }
  tabId = tab.id;

  const state = await send('getState', { tabId });
  if (!state.ok) {
    showError(state.error);
    return;
  }

  maxVolume = state.prefs.maxVolume;
  $('volume').max = maxVolume;
  $('scale-max').textContent = `${maxVolume}%`;
  for (const button of $('presets').children) {
    button.hidden = Number(button.dataset.volume) > maxVolume;
  }
  audio = state.audio;
  render();
  await refreshTabs();

  if (state.restricted) {
    showError('This page is protected by the browser and its sound cannot be changed.');
    return;
  }
  $('controls').disabled = false;

  if (state.saved && !state.active) {
    await change({});
    if ($('message').hidden) {
      $('status').textContent = `Saved settings for ${state.host} were applied.`;
    }
  } else if (state.active) {
    $('status').textContent = 'The booster is active in this tab.';
  }
}

init();
