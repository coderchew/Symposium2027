# ACER Innovation Symposium 2027 — promotional website

A static, single-page site (HTML + CSS + vanilla JavaScript). No server, build step, network
requests, cookies or analytics. Three.js (r149) and the fonts are stored locally.

## Run it

- **Simplest:** double-click `index.html`. It works from `file://`.
- **Static server (optional):** from this folder run `python -m http.server 8000`, then open
  localhost:8000 in a browser. You can also upload the folder as-is to any static host.

## Set the event date

Open `js/config.js` and edit the two lines at the top (Singapore time, UTC+08:00). Replace `MM`
with the month (01-12) and `DD` with the day (01-31):

```js
const EVENT_START = '2027-MM-DDT14:00:00+08:00';
const EVENT_END   = '2027-MM-DDT17:00:00+08:00';
```

- While the values still contain `MM` / `DD` (or are invalid), the hero shows **"Date to be announced"**.
- Before the start: a live countdown. Between start and end: **"Happening Now"**. After the end:
  **"Thank you for joining us"**.
- On the event day, the programme timeline highlights the current time slot.

## Edit the projects

All project content lives in `js/projects-data.js`: title, optional short title, unit,
`description` (leave `''` until ready; the card hides it while empty), `category`, `zone` and
`tags` (e.g. `['AI', 'Automation']`). Add, remove or reorder entries there; S/N numbers, the
project cards and their planets, the jumper, the tables, the exhibition zone lists and the
"By the Numbers" booth counters all update automatically. Nothing in `index.html` needs to change.

Each project group starts with a full-screen animated "Sector" title. In the project section,
one scroll (wheel, trackpad, arrow/Page keys or a swipe) moves exactly one planet; scrolling past
the first or last stop releases you back to normal scrolling.

(A `.js` data file is used rather than `.json` because browsers block `fetch()` of local files
when the page is opened from `file://`.)

## Swap the certificate image

The certificate is shown from a single `<img id="certificate-image">` in `index.html`
(search for `CERTIFICATE IMAGE`). Do one of the following:

1. Replace the file `certificate.png` in `assets/images/` with the new image, keeping the same name, **or**
2. change that one `src` attribute to point to the new file.

Any aspect ratio works (portrait or landscape). The full-screen lightbox reuses the same image
automatically. The file currently there is a plain placeholder.

## Swap the keychain fallback image

The 3D NFC keychain is drawn in WebGL. On devices without WebGL, a static image is shown instead:
`assets/images/nfc-keychain.png`. Replace that file, keeping the same name.

## Other assets

| File | Used for |
|---|---|
| `assets/images/logo.png` | Hero and footer logo (transparent PNG made from `acer-symposium-logo.jpg`) |
| `assets/images/emblem.png` | Nav badge and favicon (from `acer-formation-logo.png`) |
| `assets/images/innovation-wordmark.png` | Footer wordmark (from `acer-innovation-logo.png`) |

## Tuning

`js/config.js` also holds the 3D quality tiers (`QUALITY_TIERS`), the DPR caps, the FPS threshold
for automatic downgrades, the shooting-star interval and `FORCE_QUALITY` (to pin a tier).

## Files

```
index.html            page content (event text; project list comes from projects-data.js)
css/styles.css        styles; colours are CSS custom properties in :root
js/config.js          event date + tunables
js/projects-data.js   project list (edit this to change projects)
js/projects.js        builds project cards, jumper, tables, zone lists, counters from the data
js/main.js            countdown, nav, intro, logo animation, reveals, counters, zone map,
                      project jumper, lightbox, timeline (one requestAnimationFrame loop)
js/universe.js        Three.js universe: starfield, galaxies, nebulae, comets, planets, ring gates,
                      plus the 2D-canvas fallback
js/keychain3d.js      interactive 3D NFC keychain
js/cursor.js          animated rocket mouse cursor (mouse/trackpad only; delete its <script> tag to disable)
vendor/three.min.js   Three.js r149 (MIT, see vendor/three.LICENSE.txt)
assets/fonts/         Orbitron + Exo 2 (woff2, SIL Open Font License)
```
