# OpticSense — Interactive Photography Studio & iOS Camera Advisor

An interactive, animation-driven photography studio and **native iOS app** themed in **Claude's warm editorial palette** (`#FAF9F5` parchment, `#D97757` terracotta, `#141413` ink, `#3D7A5A` sage), built around the **camera's optical perspective** and **Sony E-Mount cameras** (defaulting to the **Sony α6700**).

- **Live Web App**: https://sakethkumar6.github.io/optic-sense/
- **Sideloadable iPhone `.ipa`**: Download **`OpticSense-iOS.ipa`** from the [GitHub Releases](https://github.com/Sakethkumar6/optic-sense/releases) page!

## Highlights

- **Live Shoot (Photo & Video Real-Camera Advisor)**: Open your iPhone camera inside OpticSense to meter real ambient light (`EV100`, `ISO`, `Shutter`, `Kelvin`, gyro stability & motion) and detect what you are shooting via on-device **Apple Vision** (groups of 4+ faces, portraits, wildlife/animals, action, water, night, indoor warm light). Get instant, exact settings to dial on your **Sony α6700** (or any of 10 Sony bodies) — including 180° cinema shutter rules (`1/50s` at `24p`, `1/125s` at `60p`), automatic ND filter calculation, Dual Base ISO targeting, and Sony AI Autofocus modes — while capturing real Photos & Videos straight into your Photos library with a persistent Shot Log.
- **iOS 26 Liquid Glass Navigation & Native Haptics**: Refractive floating Liquid Glass bottom capsule (`Journey`, `Lab`, `Scenarios`, `Sony`) with a spring-gliding active glass lens droplet, a detached circular Liquid Glass **Live** camera orb, adaptive Smoked Dark Liquid Glass over the live camera feed, iOS bottom sheets with safe-area notch/home-indicator insets, and tactile native haptics (`@capacitor/haptics`).
- **Inside-the-Camera Optical Cutaway**: Real-time animated light rays, moving focus lens group, ND filter plate, front-on **9-blade mechanical aperture iris**, shutter flash, **APS-C vs. Full-Frame** sensor box, IBIS stabilization indicators, and ISO signal gain visualizer.
- **10 Sony E-Mount Camera Bodies**: Defaulting to **Sony α6700**, plus **α6400**, **ZV-E10 II**, **FX30**, **α7C II**, **α7 IV**, **α7R V**, **α7S III**, **α9 III** *(Global Shutter)*, and **α1 II** — with a true-scale E-Mount Sensor Comparator.
- **9-Step Guided Beginner Journey & 12 Real-World Scenarios**: Group Photo (5+ people), Heavy Rain, Night City, Golden Morning, Pitch Dark / Milky Way Astro, Wildlife & Fast Animals, National Parks, Flowing Waterfalls (ND filter), Creamy Bokeh Portrait, Fast Sports (Rolling vs. Global Shutter), Harsh Midday Sun, and Indoor Candlelit Event.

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
