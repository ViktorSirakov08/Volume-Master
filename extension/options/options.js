import { LIMITS, MAX_SITES, parseImport } from '../lib/settings.js';
import { getPrefs, getSites, removeSite, savePrefs, setSites } from '../lib/storage.js';

const $ = (id) => document.getElementById(id);
const form = $('prefs');
const NUMBER_FIELDS = ['maxVolume', 'step'];
const CHECKBOXES = ['rememberSites', 'showOverlay', 'limiter'];
const MAX_FILE_SIZE = 200 * 1024;

function notify(text, isError = false) {
  $('message').textContent = text;
  $('message').classList.toggle('error', isError);
  if (isError) $('message').scrollIntoView({ block: 'nearest' });
}

async function loadPrefs() {
  const prefs = await getPrefs();
  for (const name of NUMBER_FIELDS) form.elements[name].value = prefs[name];
  for (const name of CHECKBOXES) form.elements[name].checked = prefs[name];
}

async function onSubmit(event) {
  event.preventDefault();
  const prefs = {};
  const errors = [];

  for (const name of NUMBER_FIELDS) {
    const input = form.elements[name];
    const { min, max } = LIMITS[name];
    const value = Number(input.value);
    const valid = input.value !== '' && Number.isInteger(value) && value >= min && value <= max;
    input.setAttribute('aria-invalid', !valid);
    if (valid) {
      prefs[name] = value;
    } else {
      errors.push(`${input.parentElement.textContent.trim()}: whole number from ${min} to ${max}.`);
    }
  }
  if (errors.length > 0) {
    notify(errors.join(' '), true);
    return;
  }

  for (const name of CHECKBOXES) prefs[name] = form.elements[name].checked;
  await savePrefs(prefs);
  notify('Settings saved.');
}

function createRow(host, site) {
  const row = document.createElement('tr');
  for (const text of [host, `${site.volume}%`, `+${site.bass} dB`, `+${site.voice} dB`]) {
    const cell = document.createElement('td');
    cell.textContent = text;
    row.append(cell);
  }

  const button = document.createElement('button');
  button.textContent = 'Delete';
  button.setAttribute('aria-label', `Delete ${host}`);
  button.addEventListener('click', async () => {
    await removeSite(host);
    notify(`Settings for ${host} were deleted.`);
  });

  const cell = document.createElement('td');
  cell.append(button);
  row.append(cell);
  return row;
}

async function renderSites() {
  const sites = await getSites();
  const hosts = Object.keys(sites).sort();
  const rows = hosts.map((host) => createRow(host, sites[host]));

  if (rows.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 5;
    cell.textContent = 'No saved sites yet.';
    row.append(cell);
    rows.push(row);
  }
  $('sites').replaceChildren(...rows);
  $('export').disabled = hosts.length === 0;
  $('clear').disabled = hosts.length === 0;
}

async function exportSites() {
  const text = JSON.stringify({ sites: await getSites() }, null, 2);
  const link = document.createElement('a');
  link.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(text);
  link.download = 'sound-booster-sites.json';
  link.click();
}

async function importSites(file) {
  if (file.size > MAX_FILE_SIZE) throw new Error('The file is too large (over 200 KB).');
  const { sites, skipped } = parseImport(await file.text());
  const count = Object.keys(sites).length;
  if (count === 0) throw new Error('The file has no valid entries.');

  const merged = Object.entries({ ...(await getSites()), ...sites }).slice(-MAX_SITES);
  await setSites(Object.fromEntries(merged));
  notify(`Imported entries: ${count}. Skipped invalid entries: ${skipped}.`);
}

async function renderShortcuts() {
  const commands = await chrome.commands.getAll();
  const items = commands
    .filter((command) => !command.name.startsWith('_'))
    .map((command) => {
      const item = document.createElement('li');
      item.textContent = `${command.description}: ${command.shortcut || 'not set'}`;
      return item;
    });
  $('shortcuts').replaceChildren(...items);
}

window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  notify(event.reason.message, true);
});

form.addEventListener('submit', onSubmit);
$('export').addEventListener('click', exportSites);
$('import').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (file) {
    try {
      await importSites(file);
    } finally {
      event.target.value = '';
    }
  }
});
$('clear').addEventListener('click', async () => {
  if (!confirm('Delete the settings for all sites?')) return;
  await setSites({});
  notify('All entries were deleted.');
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.sites) renderSites();
});

loadPrefs();
renderSites();
renderShortcuts();
