# OpticSense

OpticSense helps photographers try camera settings, meter a real scene and keep the settings that worked for their Sony E-mount camera. It runs in a browser and as a Capacitor iOS app. The default camera is the Sony α6700.

[Published web app](https://sakethkumar6.github.io/optic-sense/) · [iPhone builds and release notes](https://github.com/Sakethkumar6/optic-sense/releases)

## Using the app

- **Studio** opens on a practice photo. Choose a scene, tap the photo to focus, then drag a colored slider or tap its number to type a value. The meter, histogram and optical diagram respond to your settings. The five generated practice scenes simulate changes in brightness, framing, focus and color. They stay out of History.
- **Gear** shows the selected camera's specifications. Add your lenses, filters and accessories so the recommendations take your kit into account. The camera picker in the header switches among ten Sony bodies.
- **Live** uses a camera or up to five selected photos to suggest settings for a photo or video shoot. The iOS app uses AVFoundation and Vision. The web version can analyze camera frames and imported photos. Choose photos if camera access is unavailable.
- **History** keeps the latest 60 shoots on this device. Search or filter them, compare readings with suggested settings and rate the result. History stores measurements and recommendations without photos or thumbnails. Videos explicitly saved to Photos are separate.
- **Coach** summarizes your feedback and learning data. Optional chat integrations can share a brief with a provider you choose.

Drag across the dock or tap a tab to switch workspaces. Each main tab remembers its scroll position. Tap the selected tab to return to the top. Scroll down to minimize the dock and scroll up, tap the small icon or swipe it right to expand. Leaving Live releases the camera. Finish a video before switching tabs.

Studio starts in Dark on a new install. The theme button cycles through Dark, OLED and Light. The app remembers the selection and respects the system's Reduce Motion preference.

## Local development

Use Node.js 24 for the full toolchain, including the Capacitor CLI.

```sh
npm ci
npm run dev
```

Use localhost or an HTTPS origin for browser camera access.

## Browser checks

```sh
npx playwright install chromium webkit
npm run lint
npm run test:ui
```

The test script builds the app and serves it locally. It checks small and large layouts, navigation, gestures, scroll restoration, controls, camera selection, gear, photo imports, history, feedback, themes and reduced motion in Chromium and WebKit. It also checks delayed permissions, interrupted capture and camera cleanup in Chromium with a synthetic video stream. Test sessions use isolated browser storage.

## Building for iOS

```sh
npm run build
npx cap sync ios
npx cap open ios
```

Build the App target in Xcode on macOS. After web-only changes, run `npm run build` and `npx cap copy ios` to refresh the embedded web assets.

On an iPhone, check safe-area spacing in both orientations, keyboard dismissal, haptics, permission denial and retry, camera focus and zoom, interrupted recordings, saving to Photos and camera shutdown when leaving Live. Browser tests cannot exercise these native behaviors.

Published iPhone packages are available as `OpticSense-iOS.ipa` on the [releases page](https://github.com/Sakethkumar6/optic-sense/releases). For sideloading, use an iOS signing tool such as AltStore, SideStore or Sideloadly. If iOS asks you to trust your developer profile, review it in **Settings → General → VPN & Device Management**.
