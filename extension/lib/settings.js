export const LIMITS = {
  volume: { min: 0, max: 600 },
  maxVolume: { min: 100, max: 600 },
  bass: { min: 0, max: 15 },   // decibels
  voice: { min: 0, max: 12 },  // decibels
  step: { min: 1, max: 50 }
};

export const DEFAULT_AUDIO = { volume: 100, bass: 0, voice: 0, mono: false, muted: false };

export const DEFAULT_PREFS = {
  step: 10,
  maxVolume: 600,
  rememberSites: true,
  showOverlay: true,
  limiter: true
};

export const MAX_SITES = 500;

export function toNumber(value, limit, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(limit.max, Math.max(limit.min, Math.round(number)));
}

function toBoolean(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

export function cleanAudio(input, maxVolume = LIMITS.volume.max) {
  const data = input || {};
  const volume = toNumber(data.volume, LIMITS.volume, DEFAULT_AUDIO.volume);
  return {
    volume: Math.min(volume, maxVolume),
    bass: toNumber(data.bass, LIMITS.bass, DEFAULT_AUDIO.bass),
    voice: toNumber(data.voice, LIMITS.voice, DEFAULT_AUDIO.voice),
    mono: toBoolean(data.mono, DEFAULT_AUDIO.mono),
    muted: toBoolean(data.muted, DEFAULT_AUDIO.muted)
  };
}

export function cleanPrefs(input) {
  const data = input || {};
  return {
    step: toNumber(data.step, LIMITS.step, DEFAULT_PREFS.step),
    maxVolume: toNumber(data.maxVolume, LIMITS.maxVolume, DEFAULT_PREFS.maxVolume),
    rememberSites: toBoolean(data.rememberSites, DEFAULT_PREFS.rememberSites),
    showOverlay: toBoolean(data.showOverlay, DEFAULT_PREFS.showOverlay),
    limiter: toBoolean(data.limiter, DEFAULT_PREFS.limiter)
  };
}

export function isNeutral(audio) {
  return audio.volume === 100 && audio.bass === 0 && audio.voice === 0 && !audio.mono;
}

export function siteName(address) {
  try {
    const url = new URL(address);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.hostname || null;
  } catch {
    return null;
  }
}

export function isRestrictedUrl(url) {
  if (!url) return false;
  const blocked = [
    'chrome:', 'edge:', 'brave:', 'opera:', 'vivaldi:', 'about:', 'devtools:',
    'chrome-extension:', 'extension:', 'view-source:',
    'https://chromewebstore.google.com', 'https://chrome.google.com/webstore',
    'https://microsoftedge.microsoft.com/addons'
  ];
  return blocked.some((start) => url.startsWith(start));
}

export function parseImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (!data || typeof data.sites !== 'object' || data.sites === null || Array.isArray(data.sites)) {
    throw new Error('The file does not contain a list of sites ("sites").');
  }
  const sites = {};
  let skipped = 0;
  for (const [host, value] of Object.entries(data.sites)) {
    const validHost = siteName('https://' + host) === host;
    const validValue = value !== null && Number.isFinite(value?.volume);
    if (validHost && validValue && Object.keys(sites).length < MAX_SITES) {
      sites[host] = { ...cleanAudio(value), muted: false };
    } else {
      skipped++;
    }
  }
  return { sites, skipped };
}
