# Weather — Real-Time Atmospheric Telemetry, 3D WebGL Engine & Geospatial Radar

A zero-API-key, client-side meteorological application built with **React 19**, **Vite 8**, **Three.js**, **Leaflet**, and **plain CSS**. It unifies real-time numerical weather prediction feeds, physically-based procedural 3D weather sculptures, satellite/radar/thermal geospatial overlays, and custom SVG meteorological instruments inside a responsive glassmorphism bento architecture.

---

## Key Engineering Highlights

- **Zero-Key Multi-Source Data Pipeline**: Aggregates geocoding, 24-hour/7-day forecasts, air quality (`US AQI`, `EU AQI`, `PM2.5`), a $5 \times 5$ regional surface temperature lattice, and live precipitation radar tiles without authentication tokens or backend proxies.
- **Procedural 3D WebGL Weather Engine (`Three.js`)**: Synthesizes 9 distinct composite `THREE.Group` weather sculptures (`ExtrudeGeometry`, `LatheGeometry`, `InstancedMesh`, `MeshPhysicalMaterial`, `RoomEnvironment` PMREM IBL) plus a reflective lakeside horizon stage, rendered full-bleed behind hero typography with interactive pointer-drag orbit and 3 damped camera views (`Scene`, `Model`, `Orbit`).
- **Geospatial Satellite, Radar & Bilinear Thermal Map (`Leaflet`)**: Combines Esri World Imagery satellite tiles + boundary/place overlays (with a `Dark` mode toggle), RainViewer live radar tiles (`maxNativeZoom: 7` upscaled cleanly to zoom 18), and a client-side $120 \times 120$ bilinear-interpolated thermal field canvas.
- **Graphical Telemetry & Instruments**: Catmull-Rom cubic Bezier hourly temperature spline, interactive 7-day high/low thermal envelope + precipitation probability graph, SVG wind compass dial, UV/AQI gradient scales, and quadratic Bezier solar arc.
- **Deterministic State & Browser Resilience**: Coordinate-bucketed `localStorage` TTL caching (`15 min`), `Promise.allSettled` fault isolation for secondary air-quality feeds, race-free debounced autocomplete (`350 ms`), and `gl.fenceSync` pacing for software WebGL fallback renderers.

---

## System Architecture

```text
+-----------------------------------------------------------------------------+
|                               UI Layer (React 19)                           |
|  SearchBar  |  CurrentWeather (WeatherScene3D)  |  HourlyStrip  |  Daily    |
|             |  WeatherMap (Leaflet + Canvas)    |  MetricsGrid  |           |
+------------------------------------+----------------------------------------+
                                     | Normalized Domain Model
+------------------------------------v----------------------------------------+
|                        useWeather Hook & Formatters                         |
|  - Persisted unit (°C/°F), lastLocation, favorites (0.01° epsilon match)    |
|  - Effect cancellation flags & Geolocation error state machine              |
+------------------------------------+----------------------------------------+
                                     | Strict Schema Boundary
+------------------------------------v----------------------------------------+
|                     weatherService.js (Data & Cache Layer)                  |
|  - Open-Meteo Forecast / Geocoding / Air Quality (Promise.allSettled)       |
|  - RainViewer Weather Maps JSON (latest nowcast/past frame)                 |
|  - 5x5 Multi-Point Thermal Grid + 15-min coordinate localStorage TTL cache  |
+-----------------------------------------------------------------------------+
```

### Strict Normalization Contract

Raw upstream API field names (`temperature_2m`, `apparent_temperature`, `relative_humidity_2m`, `weather_code`, `pressure_msl`, etc.) never cross the service boundary. Every payload is normalized in `src/api/weatherService.js` into:

```ts
{
  location: { name, region, country, lat, lon, timezone },
  current:  { time, temp, feelsLike, code, isDay },
  hourly:   Array<{ time, temp, precipProb, code, isDay }>, // 24 points
  daily:    Array<{ date, max, min, code, precipProb, sunrise, sunset }>, // 7 days
  metrics:  { humidity, pressure, precipitation, windSpeed, windDir, uv, aqiUS, aqiEU, pm25, sunrise, sunset }
}
```

Hourly `isDay` is derived per timestamp by matching its `YYYY-MM-DD` date prefix against `daily` and comparing wall-clock ISO-8601 strings (`time >= sunrise && time < sunset`), avoiding timezone drift across remote locations.

---

## Mathematical & Algorithmic Foundations

### 1. Bilinear Spatial Thermal Interpolation (`WeatherMap.jsx`)

To render a smooth regional temperature layer without a tile server, `getTemperatureGrid(lat, lon)` queries a $5 \times 5$ coordinate lattice centered at $(\phi_0, \lambda_0)$:

$$\phi_r = \text{clamp}\big(\phi_0 + \Delta\phi_r,\; -85,\; 85\big), \quad \Delta\phi \in \{-3.0^\circ, -1.5^\circ, 0^\circ, +1.5^\circ, +3.0^\circ\}$$

$$\lambda_c = \text{wrap}_{[-180, 180)}\big(\lambda_0 + \Delta\lambda_c\big), \quad \Delta\lambda \in \{-3.6^\circ, -1.8^\circ, 0^\circ, +1.8^\circ, +3.6^\circ\}$$

For every pixel $(x, y)$ in the $120 \times 120$ offscreen canvas, normalized lattice coordinates $(u, v)$ map north-up ($y = 0 \implies v = 4$) and interpolate bilinearly across the enclosing cell $[r_0, r_1] \times [c_0, c_1]$:

$$T(u, v) = (1 - f_y)\big((1 - f_x)T_{r_0,c_0} + f_x T_{r_0,c_1}\big) + f_y\big((1 - f_x)T_{r_1,c_0} + f_x T_{r_1,c_1}\big)$$

Temperatures $T \in [-10^\circ\text{C}, 40^\circ\text{C}]$ are mapped piecewise-linearly across a 6-stop RGB thermal ramp and projected onto the map bounds via `L.imageOverlay`.

### 2. Catmull-Rom Temperature Splines (`HourlyStrip.jsx` & `DailyForecast.jsx`)

Both the 24-hour trend curve and the 7-day high/low thermal envelope convert discrete sample points $\{P_i\}_{i=0}^{n-1}$ into $C^1$-continuous cubic Bezier segments with endpoint-clamped tangents:

$$C_{1,i} = P_i + \frac{P_{i+1} - P_{\max(0,\, i-1)}}{6}, \qquad C_{2,i} = P_{i+1} - \frac{P_{\min(n-1,\, i+2)} - P_i}{6}$$

### 3. Quadratic Bezier Solar Kinematics (`MetricsGrid.jsx`)

Given current local time $\tau$ and daily $(\tau_{\text{rise}}, \tau_{\text{set}})$, normalized solar progress $t = \text{clamp}\big(\frac{\tau - \tau_{\text{rise}}}{\tau_{\text{set}} - \tau_{\text{rise}}}, 0, 1\big)$ evaluates the sun marker along the horizon arc $P_0=(12,52),\, P_1=(90,4),\, P_2=(168,52)$:

$$B(t) = (1 - t)^2 P_0 + 2(1 - t)t P_1 + t^2 P_2$$

### 4. Frame-Rate-Independent Camera Damping (`WeatherScene3D.jsx`)

Transitions across camera views (`Scene`, `Model`, `Orbit`) and pointer-drag inertia use exponential decay:

$$x_{k+1} = \text{damp}(x_k,\, x_{\text{target}},\, \lambda,\, \Delta t) = \text{lerp}\big(x_k,\, x_{\text{target}},\, 1 - e^{-\lambda \Delta t}\big)$$

with $\Delta t = \min(\text{clock.getDelta}(), 0.1)$ to prevent numerical overshoot on tab wake-up.

### 5. Software WebGL Fence Pacing (`WeatherScene3D.jsx`)

When `WEBGL_debug_renderer_info` identifies a CPU rasterizer (`SwiftShader`, `llvmpipe`, `softpipe`, `Basic Render`), pixel ratio is capped at `1.0`, shadow maps are disabled, and rendering switches from tight `requestAnimationFrame` loops to `gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)` polling (`afterDraw`) so CPU draws never block UI responsiveness.

---

## Repository Layout

```text
├── index.html                        # Entry document & OpenGraph metadata
├── package.json                      # Dependencies & scripts
├── tsconfig.json                     # Compiler configuration
├── vite.config.ts                    # Vite 8 build config with manual chunk splitting
├── public/icons/                     # 9 custom 24x24 stroke-only weather SVG icons
└── src/
    ├── main.jsx                      # Null-safe React 19 root mount
    ├── App.jsx                       # Top-level layout & body[data-theme] controller
    ├── index.css                     # Plain CSS @property themes, glassmorphism, bento grid
    ├── api/weatherService.js         # Open-Meteo & RainViewer fetchers + 15-min TTL cache
    ├── hooks/useWeather.js           # Location, °C/°F unit, favorites & geolocation state
    ├── three/weatherModels.js        # 9 procedural composite 3D weather models & terrain
    ├── utils/
    │   ├── formatters.js             # Unit conversions, compass bearings, AQI/UV bands
    │   └── themeMapper.js            # WMO code (0..99) -> condition label, theme & icon
    └── components/
        ├── SearchBar.jsx             # 350ms debounced city search + mobile-safe dismissal
        ├── CurrentWeather.jsx        # Full-bleed 3D hero card + contrast scrim + view toggle
        ├── WeatherScene3D.jsx        # Three.js WebGL lifecycle, RoomEnvironment & drag orbit
        ├── HourlyStrip.jsx           # 24-hour scrollable forecast + temperature spline
        ├── DailyForecast.jsx         # Interactive 7-day thermal envelope & rain % graph
        ├── WeatherMap.jsx            # Leaflet satellite/dark map + radar/thermal overlays
        └── MetricsGrid.jsx           # Wind compass, UV/AQI scales, humidity & solar arc
```

---

## Data Sources & Attribution

| Stream | Provider | Key Required | Caching |
| :--- | :--- | :---: | :--- |
| Geocoding | Open-Meteo Geocoding API | None | Debounced (`350 ms`) |
| Current, Hourly & 7-Day Forecast | Open-Meteo Forecast API | None | `localStorage` (`15 min` TTL) |
| Air Quality (`US AQI`, `PM2.5`) | Open-Meteo Air Quality API | None | `localStorage` (`15 min` TTL) |
| $5 \times 5$ Surface Temperature Grid | Open-Meteo Multi-Point Query | None | `localStorage` (`15 min` TTL) |
| Live Precipitation Radar | RainViewer Weather Maps API | None | Live latest frame |
| Satellite Base & Labels | Esri World Imagery & Boundaries | None | Browser HTTP tile cache |
| Dark Vector Base | CartoDB Dark Matter | None | Browser HTTP tile cache |

---

## Local Development & Build

### Prerequisites

- **Node.js** `>= 20`
- **npm** `>= 10`

### Commands

```bash
# Install dependencies
npm install

# Start development server on port 3000
npm run dev

# Run TypeScript static check
npm run lint

# Build production bundle into dist/
npm run build

# Preview production bundle locally
npm run preview
```

---

## Browser & Accessibility Guarantees

- **Stacking Context Isolation**: Explicit `z-index` layering keeps the search autocomplete dropdown above sibling `backdrop-filter` cards and isolates Leaflet's internal panes (`z-index: 200–700`) inside `.map-frame` (`isolation: isolate`).
- **Mobile Touch Ergonomics**: Search dismissal uses `pointerdown` and `focusin` containment checks rather than `onBlur` race conditions, with $\ge 40\text{px}$ touch targets and `touch-action: none` on the interactive 3D canvas.
- **Reduced Motion**: Honors `@media (prefers-reduced-motion: reduce)` across CSS `@property` background transitions, Three.js continuous animations, and Leaflet `setView` panning.
- **Zero External Secrets**: Runs purely in the browser with no `.env` secrets required.
