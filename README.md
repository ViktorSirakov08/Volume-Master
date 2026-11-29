# Volume Master - Boosts Sound (+ Bass & Voice Clarity) up to 600%

A browser extension for Chrome, Edge and other Chromium browsers (version 116+, Manifest V3).
<br>TUES, Applications with Graphical User Interfaces, 2026/2027.

## Problem and Purpose
Many videos, lectures and online meetings are too quiet even at full system volume.<br>
The extension boosts the sound **of a single tab** up to 600% without affecting other tabs.

## Features
- 0 – 600% slider, preset buttons and typed values
- Bass boost, voice clarity, mono sound and mute
- Distortion protection (limiter)
- Remembers settings for each site
- List of tabs with sound, with switching and stopping
- Shortcuts `(Alt/Option) + Shift + Up / Down / M` with an on-page indicator
- Badge with the current value on the icon
- Settings page with export and import of saved sites
- Light and dark theme

## What are you installing?
![popup](extension-img.png)
![settings](extension-settings.png)

## Installation
1. Navigate to 'Releases' and download the latest edition of the extension.
2. Extract the archive.
3. Open `chrome://extensions` (or `edge://extensions`).
4. Turn on **Developer mode**.
5. Click **Load unpacked** and choose the `extension` folder.
6. Pin the icon, open a page with sound and click the icon.

## Structure
| File | Role |
|---|---|
| `manifest.json` | description, permissions, shortcuts |
| `background.js` | service worker: capture, memory, badge, events |
| `offscreen/` | sound processing |
| `popup/` | main interface |
| `options/` | settings and saved sites |
| `overlay.js` | script injected into the page for the shortcut indicator |
| `lib/` | data checks, storage, shared style |

**How the sound works:** `chrome.tabCapture` gives an ID for the tab's sound stream. The offscreen page opens it with
`getUserMedia` and sends it through:
<br> `mono → bass → voice → volume → limiter → speakers`.
<br>
The offscreen page is needed because a Manifest V3 service worker has no Web Audio API.

**Communication:** each message has a `target` (`background` or `offscreen`), and the receiver checks that
the sender is this extension.

## Permissions
| Permission | Purpose |
|---|---|
| `activeTab` | access to the current tab only after a user action |
| `tabCapture` | capturing the tab's sound |
| `offscreen` | page for sound processing |
| `storage` | preferences and saved sites |
| `scripting` | on-page indicator for shortcuts |
| `tabs` (**optional**) | names of all tabs with sound; requested only with a button |

There is no permanent access to websites, no network requests and no data collection. Sound is not recorded.

## Error handling
- Browser system pages and extension stores: a message is shown and the controls are disabled.
- Capture failure or a tab already captured: a message is shown.
- Invalid typed number or setting: the field is marked and nothing is saved.
- Invalid or too large import file: rejected. Invalid entries are skipped.
- Damaged stored values: replaced with defaults.
- Closed tab: its audio resources are released.

## Known limitations
- Saved settings are applied when you **open the popup or use a shortcut**, not when the page loads, the browser allows capture only after a user action.
- While a tab is captured, full-screen video may not hide the browser bars (press `F11`).
- Opening another site in a boosted tab keeps the current boost until you change or reset it.
- **Reset** releases the tab and deletes the site's saved settings. The `x` button only stops boosting.

## Testing
Automated tests (Node 18+): `npm test`

| # | Action | Expected result |
|---|---|---|
| 1 | Move the slider to 300% on a video | Louder sound, badge "300" |
| 2 | Mute, then Unmute | Badge "OFF", then the previous value |
| 3 | Type "abc" or 900 and press Enter | Error message, sound unchanged |
| 4 | Close the tab, reopen the site, click the icon | Saved value is applied |
| 5 | Reset | 100%, no badge, site deleted |
| 6 | `(Alt/Option) + Shift + Up` | +10% and an on-page indicator |
| 7 | Open `chrome://extensions` and click the icon | Message, controls disabled |
| 8 | Boost two tabs differently | Independent values, both listed |
| 9 | Set the maximum to 200% | Slider and active tabs are limited |
| 10 | Import a text file | "The file is not valid JSON." |
| 11 | Restart the browser | Settings and sites are still saved |
