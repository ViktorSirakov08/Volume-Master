export function showOverlay(label, fill) {
  document.getElementById('sound-booster-overlay')?.remove();

  const box = document.createElement('div');
  box.id = 'sound-booster-overlay';
  box.setAttribute('role', 'status');
  box.style.cssText = 'all:initial; position:fixed; top:24px; right:24px; z-index:2147483647;'
    + 'min-width:170px; padding:12px 16px; border-radius:12px; background:#14171f; color:#fff;'
    + 'font:600 15px system-ui,sans-serif; pointer-events:none';

  const text = document.createElement('div');
  text.style.cssText = 'all:initial; font:inherit; color:inherit; display:block';
  text.textContent = label;

  const bar = document.createElement('div');
  bar.style.cssText = 'all:initial; display:block; height:6px; margin-top:8px; border-radius:3px;'
    + `background:#ffb020; width:${Math.round(fill * 100)}%`;

  box.append(text, bar);
  (document.fullscreenElement || document.documentElement).append(box);
  setTimeout(() => box.remove(), 1500);
}
