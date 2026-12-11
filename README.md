# OpticSense — Interactive Photography From Your Camera's Perspective

An interactive, animation-driven photography learning studio built around the **camera's optical perspective** and **Sony E-Mount cameras** (defaulting to the **Sony α6700**). Instead of reading walls of text, beginners learn by dragging real camera dials, watching light rays travel through lens elements, seeing the 9-blade mechanical iris open and close, and mastering 12 real-world scenarios live.

## Features

- **Inside-the-Camera Optical Cutaway**: Real-time animated light cone, focusing glass elements, 9-blade mechanical aperture iris, focal-plane/electronic/global shutter indicator, APS-C vs. Full-Frame sensor box overlay, and ISO gain visualizer.
- **Live Multi-Layer Viewfinder Simulator**: Procedural Canvas 2D scenes with real thin-lens Circle of Confusion Depth-of-Field blur per depth plane, EV100 exposure math, handheld IBIS camera shake, subject motion blur, star-trail threshold, rolling vs. Global Shutter skew, White Balance Kelvin grading, high-ISO sensor grain, Focus Peaking, Zebra clipping stripes, Touch-to-Focus, and a live pixel-sampled RGB + Luminance histogram.
- **Sony E-Mount Camera Collection (10 Bodies)**: Switch anytime via the header dropdown — **Sony α6700** (default), **α6400**, **ZV-E10 II**, **FX30**, **α7C II**, **α7 IV**, **α7R V**, **α7S III**, **α9 III** (Global Shutter), and **α1 II** — and compare sensor size, crop factor (`1.5×` vs `1.0×`), IBIS stops, AF points, AI chip, Dual Base ISO, and shutter readout side-by-side.
- **Wholesome 9-Step Guided Beginner Journey**: Step-by-step interactive missions covering inside the camera, aperture, shutter speed, ISO, the exposure triangle, Sony AI autofocus, focal length & crop reach, color/white balance & metering, and pitch-dark astrophotography.
- **12 Real-World Field Scenarios**:
  1. Group Photo (5+ People across 2 depth rows)
  2. Heavy Rain & Wet Streets (AF raindrop distraction + streak length)
  3. Night City & Neon Lights (handheld IBIS limit + car light trails)
  4. Golden Morning Sunrise (warm Kelvin + backlight range)
  5. Too Dark / Milky Way Night (AF hunt -> MF + Focus Peaking + 500 rule)
  6. Wildlife & Fast Animals (Sony AI Animal/Bird Eye AF + 1.5× reach)
  7. National Parks & Grand Vistas (wide-angle hyperfocal sharpness)
  8. Waterfalls & Flowing Streams (frozen droplets vs. silky mist + ND64 filter)
  9. Portrait & Creamy Bokeh (circular bokeh discs + Eye AF)
  10. Fast Sports & Global Shutter (rolling shutter lean vs. Sony α9 III)
  11. Harsh Midday Sun (Sunny 16 + Zebra highlight protection)
  12. Indoor Candlelit Event (why IBIS stabilizes hands, not moving people + warm WB)
- **Instant Photo Capture & EXIF Review**: Snap photos from the simulated EVF into the filmstrip and inspect EXIF settings and optical score.

## Run Locally

```bash
npm install
npm run dev
```

## Build for Production

```bash
npm run build
```
