# OpticSense v3.0 — Chromatic iOS 27 Optical Studio & Self-Learning Camera Advisor

An interactive, colorful **Claude × iOS 27 Liquid Glass** photography studio and **native iOS app** built around the camera’s optical perspective and **Sony E-Mount cameras** (defaulting to the **Sony α6700**).

- **Live Web App**: https://sakethkumar6.github.io/optic-sense/
- **Sideloadable iPhone `.ipa`**: Download **`OpticSense-iOS.ipa`** from the [GitHub Releases](https://github.com/Sakethkumar6/optic-sense/releases) page!

## Highlights (v3.0.0)

- **Vibrant Chromatic Claude × iOS 27 Liquid Glass UI**: Luminous Sunset Coral, Plum-Indigo, Emerald, Ocean Teal, and Golden Marigold chromatic backdrop refracting through translucent Liquid Glass panels, floating 3-tab bottom dock (`Journey · History · AI Brain`) with a gliding glass lens droplet, detached circular **Live** camera orb, adaptive Smoked Dark glass over live camera feeds, and native iOS haptics (`@capacitor/haptics`).
- **Multi-Shot, Multi-Zoom Live Shoot Analyzer (Photo & Video — Zero Hardcoded Presets!)**: Continuously senses multi-label real-world scene mixes (e.g., **People + Night + Nature/Hills + Water + Wildlife** simultaneously), dynamically plans `3–5` optical probes across your iPhone’s Ultrawide (`0.5×`), Wide (`1×`), Mid-Tele (`2×`), and Telephoto (`3×`) lenses via `AVFoundation` + `Apple Vision` + `CoreMotion`, fuses every probe’s spectral/EV100/depth-spread/motion telemetry, and computes continuous Sony camera dials (Aperture, Shutter / 180° cinema shutter, Dual Base ISO sweet spot, automatic ND stops, AF mode & Subject Detect, White Balance, and S-Log3/S-Cinetone/RAW Picture Profile).
- **On-Device Self-Learning Optical Model (`AI Brain`)**: Learns and evolves from your captured multi-shot sessions and 1-tap feedback (`Perfect`, `+Brighter`, `−Darker`, `+Bokeh`, `+Sharper`, `Faster`) via on-device 12-dimension Online SGD weight matrices + cosine-similarity k-NN prototype memory.
- **Unified Camera Journey & Specs (`Journey`)**: Full **Sony α6700** spotlight, interactive animated optical cutaway & 9-blade aperture iris, continuous smooth Liquid Glass sliders (`0` to max with tap-to-type exact numeric input), true-scale E-Mount sensor comparator, and all **10 Sony E-Mount camera bodies** (`α6700`, `α6400`, `ZV-E10 II`, `FX30`, `α7C II`, `α7 IV`, `α7R V`, `α7S III`, `α9 III`, `α1 II`).
- **Searchable Shoot History (`History`)**: Every Photo and Video multi-shot session is automatically logged with phone sensor readings vs. Sony recommendations, live search, time-window filters (`Today`, `7 Days`, `Month`, `Year`, `All`), Photo/Video filters, and inline model training feedback.

## Sideload on iPhone (`.ipa`)

1. Download **`OpticSense-iOS.ipa`** from the latest [GitHub Release](https://github.com/Sakethkumar6/optic-sense/releases).
2. Install using **AltStore**, **SideStore**, **Sideloadly** (Windows/Mac), or **TrollStore**.
3. If installing with a free Apple ID, open **Settings → General → VPN & Device Management** on your iPhone and trust your developer profile.

## Run Locally

```bash
npm install
npm run dev
```

## Build Web & Sync iOS

```bash
npm run build
npx cap sync ios
```
