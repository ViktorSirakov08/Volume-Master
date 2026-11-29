import { MAX_SITES, cleanAudio, cleanPrefs, isNeutral } from './settings.js';

export async function getPrefs() {
  const data = await chrome.storage.sync.get('prefs');
  return cleanPrefs(data.prefs);
}

export async function savePrefs(prefs) {
  await chrome.storage.sync.set({ prefs: cleanPrefs(prefs) });
}

export async function getSites() {
  const data = await chrome.storage.local.get('sites');
  return data.sites || {};
}

export async function setSites(sites) {
  await chrome.storage.local.set({ sites });
}

export async function getSite(host) {
  const sites = await getSites();
  if (!host || !sites[host]) return null;
  return cleanAudio(sites[host]);
}

export async function saveSite(host, audio) {
  if (!host) return;
  const sites = await getSites();
  delete sites[host];
  const clean = { ...cleanAudio(audio), muted: false };
  if (!isNeutral(clean)) sites[host] = clean;

  // Keep only the newest entries.
  const entries = Object.entries(sites).slice(-MAX_SITES);
  await setSites(Object.fromEntries(entries));
}

export async function removeSite(host) {
  const sites = await getSites();
  delete sites[host];
  await setSites(sites);
}
