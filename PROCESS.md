# Weather Application — Complete Architecture & Engineering Process

This document details the complete design, data pipeline, rendering architecture, 3D WebGL scene engineering, satellite mapping, graphing systems, accessibility safeguards, and bug-resolution history behind this Weather web application. Every subsystem is self-contained and operates with zero proprietary API keys, relying exclusively on open meteorological endpoints, client-side procedural graphics, and standard web platform APIs.

---

## Table of Contents

1. [System Goals & Architecture Overview](#1-system-goals--architecture-overview)
2. [Directory & Module Structure](#2-directory--module-structure)
3. [Data Layer & Open-Meteo / RainViewer Normalization](#3-data-layer--open-meteo--rainviewer-normalization)
4. [State Management & Browser Geolocation Hook](#4-state-management--browser-geolocation-hook)
5. [Glassmorphism Design System & Animated `@property` Themes](#5-glassmorphism-design-system--animated-property-themes)
6. [Procedural 3D Weather Engine (Three.js)](#6-procedural-3d-weather-engine-threejs)
7. [Interactive Satellite, Radar & Thermal Mapping (Leaflet)](#7-interactive-satellite-radar--thermal-mapping-leaflet)
8. [Graphical Forecast Reports & Meteorological Instruments](#8-graphical-forecast-reports--meteorological-instruments)
9. [Accessibility, Touch Ergonomics & Stacking Context Fixes](#9-accessibility-touch-ergonomics--stacking-context-fixes)
10. [Argument & Type Validation Audit](#10-argument--type-validation-audit)
11. [Build & Runtime Verification](#11-build--runtime-verification)

---

## 1. System Goals & Architecture Overview

The application was engineered around five core technical constraints:

- **Zero API Keys & Resilient Public Data**: Geocoding, current conditions, 24-hour forecasts, 7-day daily forecasts, 5×5 regional temperature grids, and air quality indices come from Open-Meteo's public REST APIs. Live precipitation radar tiles come from RainViewer's public weather-maps feed, and realistic Earth satellite imagery comes from Esri World Imagery tiles.
- **Strict Separation Between Raw API Shapes and UI Components**: All external API payloads are normalized inside `src/api/weatherService.js` before any React component or hook receives them. UI components never reference raw API field names (`temperature_2m`, `apparent_temperature`, `relative_humidity_2m`, `weather_code`, etc.).
- **High-Contrast Glassmorphism & Dynamic Atmosphere**: Translucent glass cards sit over an animated two-stop CSS gradient controlled by custom `@property` color definitions (`--bg1`, `--bg2`), transitioning smoothly across eight distinct day/night weather themes while preserving WCAG AA contrast for white typography.
- **Real-Time Procedural 3D Weather Models**: A dedicated Three.js WebGL engine renders composite multi-part 3D weather sculptures and horizon terrain dioramas full-bleed behind the hero typography, with interactive pointer drag rotation and three damped camera presets (`Scene`, `Model`, `Orbit`).
- **Graphical Forecasting & Precision Gauges**: Rather than static text lists, the 24-hour forecast combines scrollable hourly columns with a smooth Catmull-Rom temperature spline, the 7-day report renders an interactive dual-curve high/low temperature envelope and precipitation bar chart, and detailed atmospheric metrics render custom SVG instruments (wind compass dial, UV/AQI gradient scales, humidity bar, and quadratic Bezier solar arc).

---

## 2. Directory & Module Structure

```text
weather-app/
├── index.html                        # Document shell, OpenGraph metadata, initial theme
├── metadata.json                     # Application manifest metadata
├── package.json                      # Vite + React + Three.js + Leaflet dependencies
├── tsconfig.json                     # TypeScript/JS checker config
├── vite.config.ts                    # Vite build & dev server configuration
├── public/
│   └── icons/                        # 9 custom 24x24 white-stroke SVG weather icons
│       ├── cloud.svg
│       ├── fog.svg
│       ├── moon.svg
│       ├── partly-day.svg
│       ├── partly-night.svg
│       ├── rain.svg
│       ├── snow.svg
│       ├── storm.svg
│       └── sun.svg
└── src/
    ├── main.jsx                      # React root mount with null-safe DOM guard
    ├── App.jsx                       # Top-level composition, theme sync, bento layout
    ├── index.css                     # Plain CSS design tokens, @property themes, bento grid
    ├── api/
    │   └── weatherService.js         # Open-Meteo + RainViewer fetching, caching, normalization
    ├── hooks/
    │   └── useWeather.js             # Location, units, favorites, geolocation, request lifecycle
    ├── three/
    │   └── weatherModels.js          # Composite 3D weather models & horizon terrain builder
    ├── utils/
    │   ├── formatters.js             # Temperature, wind, compass, time, AQI, and UV formatters
    │   └── themeMapper.js            # WMO weather code -> label, kind, theme, and icon URL
    └── components/
        ├── SearchBar.jsx             # Debounced city autocomplete + geolocation trigger
        ├── CurrentWeather.jsx        # Hero card with full-bleed 3D backdrop & view presets
        ├── WeatherScene3D.jsx        # WebGL renderer lifecycle, lighting rig, camera damping
        ├── HourlyStrip.jsx           # 24-hour strip + continuous temperature spline SVG
        ├── DailyForecast.jsx         # Interactive 7-day high/low + precipitation graph
        ├── WeatherMap.jsx            # Leaflet satellite map + radar/thermal canvas overlays
        └── MetricsGrid.jsx           # Wind compass, UV/AQI scales, humidity bar, solar arc
```

---

## 3. Data Layer & Open-Meteo / RainViewer Normalization

All network calls live in `src/api/weatherService.js` and are shielded against invalid parameter types, partial failures, and storage restrictions.

### 3.1 City Geocoding (`searchCities`)

- Queries `https://geocoding-api.open-meteo.com/v1/search` with stringified `URLSearchParams` (`name`, `count: '5'`, `language: 'en'`, `format: 'json'`).
- Queries shorter than 2 trimmed characters return `[]` immediately without hitting the network.
- Normalizes each result to `{ name, region, country, lat, lon }`.

### 3.2 Parallel Forecast + Air Quality (`getWeather`)

- Weather and air-quality requests execute concurrently via `Promise.allSettled`.
- **Graceful Degradation**: If the air-quality endpoint (`https://air-quality-api.open-meteo.com/v1/air-quality`) rejects or times out, the forecast still succeeds with `aqiUS: null`, `aqiEU: null`, and `pm25: null`.
- **Solar Day/Night Derivation for Hourly Steps**: Open-Meteo's hourly stream does not directly include an `is_day` flag per future hour. During normalization, each hourly timestamp (`YYYY-MM-DDTHH:MM`) is matched against its calendar date in `daily` and compared lexicographically against `sunrise` and `sunset` (`time >= day.sunrise && time < day.sunset`). Because ISO-8601 wall-clock strings in `timezone=auto` share a uniform format, string comparison accurately drives day/night icons across all 24 hours.
- **Coordinate Caching with Caller Display Name Preservation**:
  - Normalized payloads are cached in `localStorage` under `wx:${lat.toFixed(2)}:${lon.toFixed(2)}` with a 15-minute (`900,000 ms`) TTL.
  - All `localStorage` reads and writes are wrapped in `try/catch` blocks so private browsing modes or full quotas never throw uncaught exceptions.
  - Because coordinates are rounded to two decimal places, display metadata (`name`, `region`, `country`) is injected from the caller's `loc` object on retrieval rather than frozen in the cache.

### 3.3 Radar & Regional Thermal Grid (`getRadarFrame`, `getTemperatureGrid`)

- `getRadarFrame()` polls `https://api.rainviewer.com/public/weather-maps.json`, preferring the earliest `nowcast` frame or falling back to the most recent `past` radar frame.
- `getTemperatureGrid(lat, lon)` constructs a 5×5 latitude/longitude sampling lattice spanning `±3.0°` latitude and `±3.6°` longitude around the user's current coordinates (clamping latitude to `[-85, 85]` and wrapping longitude to `[-180, 180]`), fetches all 25 current temperatures in a single comma-delimited Open-Meteo call, and caches the grid for 15 minutes under `wxgrid:${lat.toFixed(1)}:${lon.toFixed(1)}`.

---

## 4. State Management & Browser Geolocation Hook

`src/hooks/useWeather.js` encapsulates all persistent and async client state:

- **Persisted State**:
  - `unit`: `'c'` or `'f'` (controls both °C/°F temperatures and km/h vs. mph wind speeds).
  - `lastLocation`: Defaults to London (`51.5072, -0.1276`) on first visit and restores the last successfully loaded city on reload.
  - `favorites`: Array of saved location objects compared by a `0.01°` coordinate tolerance (`same(a, b)`).
- **Cancellation Flag**: Every `loc` effect registers a `let cancelled = false` guard in its cleanup function so rapid city switches never allow slow responses to overwrite newer selections.
- **Geolocation Error Mapping**: `navigator.geolocation.getCurrentPosition` handles unsupported browsers plus standard `GeolocationPositionError` codes:
  - `1` (Permission Denied): Prompts the user to search for a city instead.
  - `2` (Position Unavailable): Reports temporary unavailability.
  - `3` (Timeout): Enforces a 10-second timeout with `maximumAge: 300000` (5-minute cached GPS reuse).

---

## 5. Glassmorphism Design System & Animated `@property` Themes

Built in pure CSS (`src/index.css`) with zero CSS frameworks:

- **Typed CSS Custom Properties (`@property`)**:
  ```css
  @property --bg1 { syntax: '<color>'; inherits: true; initial-value: #1a5eb8; }
  @property --bg2 { syntax: '<color>'; inherits: true; initial-value: #3b88cc; }
  ```
  Declaring `--bg1` and `--bg2` as `<color>` properties lets the browser interpolate the fixed `160deg` background gradient smoothly over `1.2s` whenever `document.body.dataset.theme` updates.
- **Eight High-Contrast Themes**: `clear-day`, `clear-night`, `cloud-day`, `cloud-night`, `rain`, `snow`, `storm`, and `fog` — each tuned dark enough that `#ffffff` primary text and `rgba(255, 255, 255, 0.78)` muted text remain crisp.
- **Responsive Bento Grid**:
  - Mobile (`< 1024px`): Single-column vertical flow (`now` → `hourly` → `daily` → `map` → `metrics`).
  - Desktop (`>= 1024px`): Three-column asymmetric grid (`1.2fr 1fr 1fr`):
    ```text
    now     now     daily
    hourly  hourly  daily
    map     map     map
    metrics metrics metrics
    ```
- **Tabular Numerals & Reduced Motion**: `font-variant-numeric: tabular-nums` prevents horizontal digit jitter across temperatures, hourly slots, graphs, and gauges. `@media (prefers-reduced-motion: reduce)` disables CSS transitions, map panning animations, and 3D continuous motion.

---

## 6. Procedural 3D Weather Engine (Three.js)

Instead of static images or external `.glb` downloads that can fail with 404 errors, `src/three/weatherModels.js` and `src/components/WeatherScene3D.jsx` construct all 3D weather assets mathematically at runtime.

### 6.1 Composite Multi-Part Weather Sculptures (`weatherModels.js`)

Every weather icon code maps to a distinct composite `THREE.Group`:

1. **`sun` (Clear Day)**: Physical golden sphere core with clearcoat (`MeshPhysicalMaterial`), orbiting metallic corona torus ring, 12 beveled extruded sun rays (`ExtrudeGeometry`), and an additive radial canvas glow sprite.
2. **`moon` (Clear Night)**: Beveled extruded crescent silhouette (`Shape.absarc` + `ExtrudeGeometry`), sculpted surface craters, tilted metallic orbital ring, and 24 instanced twinkling octahedron stars (`THREE.InstancedMesh`).
3. **`partly-day` / `partly-night`**: Combines the animated sun or crescent moon tucked behind an 8-puff sculpted cumulus cluster with varied surface roughness and a flat grounded underside cylinder.
4. **`cloud` (Overcast)**: Dual-depth drifting cumulus clusters (foreground bright cloud + deeper slate shadow cloud) oscillating along counter-phased sine curves.
5. **`rain`**: Heavy slate nimbus cloud + 18 instanced `LatheGeometry` teardrops falling continuously with tilt and impact scale-out, paired with an expanding base water-ripple `RingGeometry`.
6. **`snow`**: Frost-tinted cloud + 22 instanced crystalline octahedron snowflakes tumbling and drifting laterally along per-instance sine phases.
7. **`storm`**: Dark thunderhead cloud + jagged beveled `ExtrudeGeometry` lightning bolt with periodic emissive surge flashes + accelerated rain streaks.
8. **`fog` (Haze / Mist)**: Diffused warm solar/lunar orb partially veiled behind four counter-drifting translucent `CapsuleGeometry` mist ribbons.

### 6.2 Lakeside Horizon Stage

Below every hero weather model sits a procedural terrain diorama (`buildHorizonStage`):
- Twin sculpted rolling hills (`SphereGeometry` hemispheres tinted by day/night/snow/storm palette).
- A reflective calm water disc (`MeshPhysicalMaterial` with `clearcoat: 0.9`, `roughness: 0.16`).
- A soft radial contact shadow plane anchored beneath the hero model to prevent visual detachment.

### 6.3 Full-Bleed Hero Layering & Text Pop

In `CurrentWeather.jsx`:
- The WebGL canvas (`WeatherScene3D`) spans 100% of `.now` at `z-index: 0` (`position: absolute; inset: 0`).
- Camera presets frame the 3D hero sculpture slightly right-of-center (`heroOffset` + shifted `target`) so the left side frames the city header and giant temperature readout cleanly.
- A directional contrast scrim (`.now-scrim`: `rgba(8, 14, 28, 0.62)` fading to `0.10`) plus multi-layered text shadows on `.now-content` make the white typography pop sharply over bright sun, cloud, and snow geometry.
- `.now-content` uses `pointer-events: none` while interactive buttons (`icon-btn` and `view-switch`) restore `pointer-events: auto`, allowing users to click and drag anywhere across the card background to rotate the 3D model!

### 6.4 Camera Presets, Software WebGL Pacing & Resource Disposal

- **Three Switchable Views**:
  - `Scene` (`horizon`): Low atmospheric perspective revealing the full lakeside horizon beneath the active weather sculpture.
  - `Model` (`sculpt`): Tight studio close-up focusing purely on the 3D weather object with the terrain smoothly tucked away.
  - `Orbit` (`orbit`): Elevated isometric angle with gentle continuous turntable rotation.
  - All camera positions, look targets, hero offsets, and pointer-drag angles interpolate smoothly via frame-rate-independent exponential damping (`THREE.MathUtils.damp`).
- **Studio IBL & Three-Point Lighting**: Every device receives a procedural `RoomEnvironment` PMREM reflection texture paired with a sky/ground `HemisphereLight`, warm directional key light, and cool rim backlight.
- **Software WebGL Guard**: Detects software renderers (`SwiftShader`, `llvmpipe`, `softpipe`, `Basic Render`) via `WEBGL_debug_renderer_info`, caps pixel ratio to `1.0`, disables shadow maps, and paces frames with `gl.fenceSync` (`afterDraw`) so headless/CPU environments never starve the main thread.
- **Zero Memory Leaks**: Switching conditions or unmounting traverses the previous `THREE.Group` to dispose every `geometry`, `material`, and `CanvasTexture`, alongside `envTex.dispose()` and `renderer.dispose()`.

---

## 7. Interactive Satellite, Radar & Thermal Mapping (Leaflet)

`src/components/WeatherMap.jsx` integrates Leaflet with two switchable base maps and two live meteorological overlays:

- **Realistic Satellite Base View (Default)**:
  - Combines **Esri World Imagery** (`World_Imagery/MapServer/tile/{z}/{x}/{y}`) for high-resolution Earth photography with **Esri World Boundaries and Places** (`World_Boundaries_and_Places/MapServer/tile/{z}/{x}/{y}`) so country borders, coastlines, and city names remain legible over satellite terrain.
  - Includes a `Satellite | Dark` toggle (`Dark` uses CartoDB Dark Matter tiles) and a `Center` button to snap back to the active city coordinates.
- **Live Precipitation Radar Overlay**:
  - Renders RainViewer `256px` radar tiles with `maxNativeZoom: 7` and `maxZoom: 18` so Leaflet cleanly upscales radar coverage when zoomed into city streets without tile 404 gaps.
- **Live Bilinear Temperature Field Overlay**:
  - Consumes the 5×5 Open-Meteo temperature grid from `getTemperatureGrid(lat, lon)` and renders a `120×120` offscreen HTML5 `<canvas>` using bilinear interpolation across a 6-stop meteorological color ramp (`-10°C` blue → `0°C` cyan → `12°C` emerald → `22°C` yellow → `30°C` orange → `40°C` red).
  - Overlays the generated PNG data URL onto the exact geographic bounding box via `L.imageOverlay` alongside crisp `L.divIcon` temperature badges synced to the app's `°C / °F` unit state.

---

## 8. Graphical Forecast Reports & Meteorological Instruments

### 8.1 Hourly Temperature Spline (`HourlyStrip.jsx`)

- Preserves the horizontally scrollable 24-hour strip (`Now` + next 23 hours, icon, temperature, and precipitation `%` when `>= 10%`).
- Plots a continuous **Catmull-Rom cubic Bezier SVG spline** underneath the hourly columns, dynamically normalized to the 24-hour min/max temperature span, with highlighted anchor dots on every hour.

### 8.2 Interactive 7-Day Forecast Graph (`DailyForecast.jsx`)

- Converts the 7-day forecast into a dual-series **SVG temperature envelope & precipitation chart**:
  - **High Temperature Curve**: Warm gold spline (`#fde047`) with per-day temperature labels above each node.
  - **Low Temperature Curve**: Cool sky-blue spline (`#7dd3fc`) with per-day temperature labels below each node.
  - **Thermal Envelope Fill**: Translucent vertical linear gradient polygon spanning smoothly between the high and low curves.
  - **Precipitation Bars**: Translucent blue vertical bars along the chart baseline proportional to each day's `precipitation_probability_max`.
  - **Interactive Day Selection**: Clicking or hovering any of the 7 day columns updates the vertical guide line, enlarges the active node markers, and displays the selected day's condition label and high/low summary in the card header.

### 8.3 Meteorological Metric Instruments (`MetricsGrid.jsx`)

- **Wind**: Custom 68×68 SVG compass dial with `N / E / S / W` cardinal markers and a dynamically rotated directional arrow (`transform="rotate(${windDir} 34 34)"`).
- **UV Index**: Full-spectrum UV risk gradient bar (`0` to `11+`) with positioned indicator pin and standard WMO category label.
- **Air Quality**: 6-band US AQI gradient scale (`0` to `300+`) with indicator marker and PM2.5 readout in `µg/m³`.
- **Humidity & Pressure**: Percentage progress bar paired with sea-level atmospheric pressure (`hPa`).
- **Sun**: Quadratic Bezier SVG solar arc (`M 12 52 Q 90 4 168 52`) calculating the sun's live coordinates `(arcX, arcY)` along the curve between sunrise and sunset timestamps.

---

## 9. Accessibility, Touch Ergonomics & Stacking Context Fixes

Several real-world UI and mobile browser issues were identified and fixed during development:

1. **Mobile Dropdown Occlusion Bug**:
   - Elements using CSS `backdrop-filter: blur(16px)` (`.btn`, `.unit`, `.card`, `.chip`) create new CSS stacking contexts. When the city search box sat in the same stacking plane (`z-index: auto`), sibling buttons and weather cards rendered directly on top of the autocomplete `.results` dropdown on narrow screens.
   - **Fix**: Assigned an explicit stacking hierarchy (`.topbar { z-index: 40 }`, `.search-wrap { z-index: 45 }`, `.search { z-index: 50 }`, `.results { z-index: 100 }`) and isolated Leaflet's internal high-`z-index` panes (`200–700`) inside `.map-frame { z-index: 1; isolation: isolate; }`.
2. **Mobile Touch Blur Race Condition**:
   - Standard `onBlur` handlers on a search wrapper can fire with `e.relatedTarget === null` on mobile touchscreens before a result button's `onClick` completes, unmounting the list before selection registers.
   - **Fix**: Replaced `onBlur` dismissal with `document` `pointerdown` and `focusin` listeners checking `wrapRef.current.contains(e.target)`, plus `Escape` key dismissal.
3. **Low-Contrast Native Search Clear Icon**:
   - On dark backgrounds, Chromium renders `<input type="search">` cancel icons in dark gray/black.
   - **Fix**: Set `color-scheme: dark`, hid `-webkit-search-cancel-button`, and added a custom accessible white `×` clear button that returns focus to the input.
4. **Touch Targets & Keyboard Focus**:
   - Enforced `min-height: 44px` on primary buttons, `40×40px` minimum on icon buttons, `aria-pressed` states on toggles, `role="listbox"`/`role="option"` on search results, `role="tablist"`/`role="tab"` on daily graph columns, and visible `:focus-visible` outlines.

---

## 10. Argument & Type Validation Audit

Running strict static checking across all `.js` and `.jsx` modules (`tsc --noEmit --checkJs`) caught and resolved the following argument and null-safety issues:

- **`URLSearchParams` Argument Types (`src/api/weatherService.js`)**:
  - Numeric options (`count: 5`, `latitude: lat`, `longitude: lon`, `forecast_days: 7`, `forecast_hours: 24`) were passed directly to `new URLSearchParams(...)`, which strictly expects `Record<string, string>`. Converted all numeric values explicitly with `String(...)` and string literals (`'5'`, `'7'`, `'24'`).
- **Nullable `localStorage.getItem` Argument (`src/hooks/useWeather.js`)**:
  - `JSON.parse(localStorage.getItem(key))` passed `string | null` to `JSON.parse(text: string)`. Guarded with `const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback;`.
- **Nullable DOM Mount Target (`src/main.jsx`)**:
  - `createRoot(document.getElementById('root'))` passed `HTMLElement | null` to `createRoot(container: Container)`. Added an explicit `if (rootEl)` guard before mounting.
- **Nullable 2D Canvas Contexts (`src/components/WeatherMap.jsx`, `src/three/weatherModels.js`)**:
  - Guarded `canvas.getContext('2d')` against `null` before calling `createImageData` / `createRadialGradient`, and guarded `SpriteMaterial` creation against a `null` texture.
- **Map & Ref Annotations (`SearchBar.jsx`, `WeatherMap.jsx`, `WeatherScene3D.jsx`, `themeMapper.js`)**:
  - Typed `useRef` and `useState` null-unions, added a safe fallback (`HTML_ESCAPE_MAP[ch] ?? ch`) in `escapeHtml`, initialized `requestedIcon` in `WeatherScene3D`'s state ref, and typed lookup dictionaries (`GEO_ERRORS`, `KINDS`, `VIEW_PRESETS`) with explicit key signatures.

---

## 11. Build & Runtime Verification

- **Production Bundle (`vite build`)**: Bundles React, Three.js, and Leaflet into optimized static assets in `dist/` and copies `public/icons/*.svg` cleanly.
- **Static Type Check (`tsc --noEmit`)**: Verifies TypeScript configuration and project sources with zero compiler errors.
- **Runtime Characteristics**: Operates completely client-side with no backend server, no environment secrets, and graceful fallback states for offline networks, denied geolocation, or unavailable overlay feeds.
