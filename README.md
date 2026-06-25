# OpenAssets — Free Stock Asset Browser (Adobe CEP Panel)

A self-contained **Adobe CEP extension** for After Effects and Premiere Pro that lets you search, preview, and import **150M+ royalty-free assets** directly into your project — with **zero API keys**. It aggregates public APIs from Unsplash, Wikimedia Commons, Internet Archive, Safebooru, and nekos.best, downloads files locally, and imports them into a tidy per-type folder structure inside the host app.

> ⚠️ **Note:** Built for the classic **CEP** runtime (CSXS 7.0+). It targets the CEP extension format used by AEFT ≥ 15.0 and PPRO ≥ 12.0. There is **no UXP port** — it relies on CEP's Node.js-enabled Chromium host (`--enable-nodejs`, `--mixed-context`, file-access flags).

---

## ✨ Features

### 🔍 Eight search categories (all keyless)
- **📷 Stock Photos** — Unsplash internal API merged with Wikimedia Commons (24 results/page).
- **🎬 Stock Video** — Wikimedia direct `.webm`/`.ogv` (with transcoding fallback) + Internet Archive movies.
- **🎵 Music** / **🔊 Sound Effects** — Internet Archive `netlabels` / `free-music-archive` collections.
- **🎨 Anime / Manga** — Safebooru + nekos.best (SFW only).
- **🖼️ PNG / Graphics** — transparent clipart from Wikimedia Commons.
- **🎥 Movies & Series** — Internet Archive public-domain films.
- **✨ VFX / Overlays** — Unsplash overlays + Internet Archive green-screen / transition footage.

### 🧠 Smart resolution
- **On-hover video resolution** — Internet Archive items store only an identifier; the playable URL is resolved lazily from `/metadata/{id}/files` when you hover or open a card, so the grid stays fast.
- **Redirect following** — the Node.js HTTP downloader follows 301/302, reports progress, and times out at 30s.
- **CORS bypass** — in the CEP host, images are fetched through Node's `https`/`http` modules and re-encoded as base64 data URLs, so canvas operations (BG removal) work cross-origin.

### ✂️ Built-in Background Remover
- A drop-zone view that removes backgrounds **entirely client-side** — no API, no server.
- **Flood-fill algorithm**: samples the four corners to estimate the background color, then flood-fills from every edge pixel with a color-distance threshold (`ΔE < 60`), making matched pixels transparent.
- **Anti-aliasing pass**: averages alpha along the transparent/opaque boundary to smooth jagged edges.
- Result can be **saved as PNG** or **imported straight into AE**.

### 📥 Download Manager
- Parallel downloads (`maxParallel: 3`) with live progress bars and status states (`queued → downloading → importing → done/error`).
- Each downloaded asset is **imported into AE/Premiere** via the ExtendScript host (`importAsset()`), sorted into `OpenAssets/{Photos,Videos,Audio,Other}` folders, and optionally added to the active comp.

### ❤️ Favorites & UX
- Favorites persist in `localStorage` (`oa_favorites`).
- Skeleton loaders, toast notifications, pagination, keyboard (`Esc`) handling, and a responsive panel (320–420px wide).

---

## 🏗️ Architecture

```
plugin ae/
├── CSXS/
│   └── manifest.xml        # CEP manifest: AEFT & PPRO hosts, CSXS 7.0
├── index.html              # Panel UI (header + grid + modal + panels)
├── css/
│   └── style.css           # Full panel styling
├── icons/
│   └── logo.svg
├── js/
│   ├── CSInterface.js      # Adobe CEP bridge library
│   └── main.js             # App logic: state, search, render, downloads, BG remover
└── jsx/
    └── hostscript.jsx      # ExtendScript: importAsset(), getOrCreateFolder(), getProjectInfo()
```

### Data flow
```
Browser/CEP UI  ──fetch()──▶  Public APIs (Unsplash / Wikimedia / IA / Safebooru)
     │                              │
     │                         normalize → asset cards
     │
     ├─ click ▶ preview modal (image / video / audio)
     ├─ ✂️     ▶ BG remover (canvas flood-fill)
     └─ 📥     ▶ Node https download → temp file
                       │
                       └─▶ csInterface.evalScript("importAsset(path,type)")
                                       │
                                       └─▶ ExtendScript adds file to app.project
```

The JS layer is **dual-mode**: it detects whether `require('fs')` and `CSInterface` exist. In CEP it uses Node for downloads and talks to the host; in a plain browser it falls back to direct `fetch()` + `URL.createObjectURL` downloads, which is handy for quick testing.

---

## 📡 Data Sources

| Category | Source | Endpoint |
|----------|--------|----------|
| Photos | Unsplash (internal) | `https://unsplash.com/napi/search/photos` |
| Photos / PNG | Wikimedia Commons | `https://commons.wikimedia.org/w/api.php` |
| Video | Wikimedia Commons | `commons.wikimedia.org` (transcoded `.webm`) |
| Video / Movies / Music / SFX / VFX | Internet Archive | `https://archive.org/advancedsearch.php` + `/metadata/{id}/files` |
| Anime | Safebooru | `https://safebooru.org/index.php?page=dapi` |
| Anime | nekos.best | `https://nekos.best/api/v2/neko` |

**No API keys are required.** All endpoints are public. The panel sends a `User-Agent: OpenAssets/1.0` header on downloads and respects each source's terms — these are public-domain or permissively-licensed assets.

---

## 🚀 Installation

CEP extensions must be placed in the OS-specific extension folder and, for unsigned panels, the host app needs PlayerDebugMode enabled.

**Windows** — copy the `plugin ae/` contents into:
```
C:\<user>\AppData\Roaming\Adobe\CEP\extensions\com.openassets.panel\
```
Then enable debug mode (registry):
```
HKEY_CURRENT_USER\Software\Adobe\CSXS.11  →  PlayerDebugMode = "1"   (string)
```
(Use the CSXS version matching your host — `CSXS.8` … `CSXS.12`.)

Restart After Effects / Premiere Pro → open **Window → Extensions → OpenAssets**.

---

## 🧩 Host Integration (ExtendScript)

`jsx/hostscript.jsx` exposes:

- `importAsset(filePath, assetType)` — imports a file and files it under `OpenAssets/{Photos|Videos|Audio|Other}`, adding it to the active comp if one is open.
- `getOrCreateFolder(parent, name)` — idempotent folder finder/creator.
- `getProjectInfo()` — returns project name, item count, and active-comp metadata as a hand-built JSON string (ExtendScript has no `JSON`).

---

*Adobe CEP panel. No external services, no API keys, no telemetry. Asset licensing follows each upstream source.*
