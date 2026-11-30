import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getRadarFrame, getTemperatureGrid } from '../api/weatherService.js';
import { formatTemp } from '../utils/formatters.js';

const TEMP_STOPS = [
  { t: -10, r: 59, g: 130, b: 246 },
  { t: 0, r: 56, g: 189, b: 248 },
  { t: 12, r: 52, g: 211, b: 153 },
  { t: 22, r: 250, g: 204, b: 21 },
  { t: 30, r: 251, g: 146, b: 60 },
  { t: 40, r: 239, g: 68, b: 68 },
];

function tempToRgb(temp) {
  if (temp <= TEMP_STOPS[0].t) {
    const s = TEMP_STOPS[0];
    return [s.r, s.g, s.b];
  }
  const last = TEMP_STOPS[TEMP_STOPS.length - 1];
  if (temp >= last.t) return [last.r, last.g, last.b];

  for (let i = 0; i < TEMP_STOPS.length - 1; i += 1) {
    const a = TEMP_STOPS[i];
    const b = TEMP_STOPS[i + 1];
    if (temp >= a.t && temp <= b.t) {
      const f = (temp - a.t) / (b.t - a.t);
      return [
        Math.round(a.r + (b.r - a.r) * f),
        Math.round(a.g + (b.g - a.g) * f),
        Math.round(a.b + (b.b - a.b) * f),
      ];
    }
  }
  return [255, 255, 255];
}

function buildThermalCanvasUrl(grid) {
  const { rows, cols, points } = grid;
  const width = 120;
  const height = 120;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(width, height);

  const valAt = (r, c) => {
    const p = points[r * cols + c];
    return p?.temp ?? 15;
  };

  for (let y = 0; y < height; y += 1) {
    const v = (1 - y / (height - 1)) * (rows - 1);
    const r0 = Math.min(rows - 2, Math.floor(v));
    const r1 = r0 + 1;
    const fy = v - r0;

    for (let x = 0; x < width; x += 1) {
      const u = (x / (width - 1)) * (cols - 1);
      const c0 = Math.min(cols - 2, Math.floor(u));
      const c1 = c0 + 1;
      const fx = u - c0;

      const t00 = valAt(r0, c0);
      const t10 = valAt(r0, c1);
      const t01 = valAt(r1, c0);
      const t11 = valAt(r1, c1);

      const t0 = t00 + (t10 - t00) * fx;
      const t1 = t01 + (t11 - t01) * fx;
      const temp = t0 + (t1 - t0) * fy;

      const [r, g, b] = tempToRgb(temp);
      const idx = (y * width + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = 175;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function createPinIcon(label) {
  return L.divIcon({
    className: 'map-pin-wrap',
    html: `<div class="map-pin"><span class="map-pin-dot"></span><span>${label}</span></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** @type {Record<string, string>} */
const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export default function WeatherMap({ location, current, unit }) {
  const [layer, setLayer] = useState('radar');
  const [basemap, setBasemap] = useState('satellite');
  const [status, setStatus] = useState('');
  const [radarTime, setRadarTime] = useState(/** @type {number | null} */ (null));
  const [tempGrid, setTempGrid] = useState(/** @type {any} */ (null));

  const containerRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const mapRef = useRef(/** @type {any} */ (null));
  const pinRef = useRef(/** @type {any} */ (null));
  const baseGroupRef = useRef(/** @type {any} */ (null));
  const overlayGroupRef = useRef(/** @type {any} */ (null));

  const validCoords = Number.isFinite(location?.lat) && Number.isFinite(location?.lon);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current || !validCoords) return undefined;

    const map = L.map(containerRef.current, {
      center: [location.lat, location.lon],
      zoom: 7,
      minZoom: 3,
      maxZoom: 16,
      zoomControl: true,
    });

    const baseGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);
    const pin = L.marker([location.lat, location.lon], {
      icon: createPinIcon(`${escapeHtml(location.name)} · ${formatTemp(current.temp, unit)}`),
      interactive: false,
      zIndexOffset: 500,
    }).addTo(map);

    mapRef.current = map;
    baseGroupRef.current = baseGroup;
    overlayGroupRef.current = overlayGroup;
    pinRef.current = pin;

    return () => {
      map.remove();
      mapRef.current = null;
      baseGroupRef.current = null;
      overlayGroupRef.current = null;
      pinRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between Satellite (Esri World Imagery + Labels) and Dark base tiles
  useEffect(() => {
    const baseGroup = baseGroupRef.current;
    if (!baseGroup) return;
    baseGroup.clearLayers();

    if (basemap === 'satellite') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 18,
          attribution: 'Tiles &copy; Esri &mdash; Maxar, Earthstar Geographics',
          zIndex: 1,
        },
      ).addTo(baseGroup);

      L.tileLayer(
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 18,
          opacity: 0.9,
          zIndex: 3,
        },
      ).addTo(baseGroup);
    } else {
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 18,
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        zIndex: 1,
      }).addTo(baseGroup);
    }
  }, [basemap]);

  // Re-center map & update location pin whenever location, temp, or unit changes
  useEffect(() => {
    const map = mapRef.current;
    const pin = pinRef.current;
    if (!map || !pin || !validCoords) return;

    const label = `${escapeHtml(location.name)} · ${formatTemp(current.temp, unit)}`;
    pin.setLatLng([location.lat, location.lon]);
    pin.setIcon(createPinIcon(label));

    const prev = map.getCenter();
    const moved =
      Math.abs(prev.lat - location.lat) > 0.01 || Math.abs(prev.lng - location.lon) > 0.01;
    if (moved) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      map.setView([location.lat, location.lon], layer === 'temp' ? 6 : 7, {
        animate: !reduced,
      });
    }
  }, [location.lat, location.lon, location.name, current.temp, unit, layer, validCoords]);

  // Fetch radar or temperature grid when layer or coordinates change
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group || !validCoords) return undefined;

    let cancelled = false;
    group.clearLayers();
    setStatus('Loading overlay…');

    if (layer === 'radar') {
      setTempGrid(null);
      getRadarFrame()
        .then((frame) => {
          if (cancelled) return;
          L.tileLayer(frame.tileUrl, {
            opacity: 0.78,
            maxNativeZoom: 7,
            maxZoom: 18,
            tileSize: 256,
            zIndex: 6,
          }).addTo(group);
          setRadarTime(frame.time);
          setStatus('');
        })
        .catch(() => {
          if (!cancelled) {
            setRadarTime(null);
            setStatus('Live radar tiles are temporarily unavailable.');
          }
        });
    } else {
      setRadarTime(null);
      getTemperatureGrid(location.lat, location.lon)
        .then((grid) => {
          if (cancelled) return;
          setTempGrid(grid);
          setStatus('');
        })
        .catch(() => {
          if (!cancelled) {
            setTempGrid(null);
            setStatus('Temperature overlay is temporarily unavailable.');
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [layer, location.lat, location.lon, validCoords]);

  // Render thermal overlay & unit-aware badges whenever tempGrid or unit changes
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group || layer !== 'temp' || !tempGrid) return;

    group.clearLayers();
    const url = buildThermalCanvasUrl(tempGrid);
    if (url) {
      L.imageOverlay(url, tempGrid.bounds, {
        opacity: 0.58,
        interactive: false,
        zIndex: 6,
      }).addTo(group);
    }

    tempGrid.points.forEach((pt, i) => {
      const row = Math.floor(i / tempGrid.cols);
      const col = i % tempGrid.cols;
      const isSample = row % 2 === 0 && col % 2 === 0 && !(row === 2 && col === 2);
      if (!isSample || pt.temp == null) return;
      L.marker([pt.lat, pt.lon], {
        interactive: false,
        zIndexOffset: 300,
        icon: L.divIcon({
          className: 'temp-badge-wrap',
          html: `<span class="temp-badge">${formatTemp(pt.temp, unit)}</span>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      }).addTo(group);
    });
  }, [layer, tempGrid, unit]);

  const recenter = () => {
    const map = mapRef.current;
    if (!map || !validCoords) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    map.setView([location.lat, location.lon], layer === 'temp' ? 6 : 7, { animate: !reduced });
  };

  const radarStamp = radarTime
    ? `Updated ${new Date(radarTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : '';

  return (
    <section className="card map-card" aria-label="Interactive weather map">
      <div className="map-head">
        <div>
          <h2>Weather map</h2>
          <p className="muted map-sub">
            {status || (layer === 'radar' ? radarStamp || 'Precipitation radar' : 'Regional surface temperature')}
          </p>
        </div>
        <div className="map-controls">
          <button
            type="button"
            className="map-center-btn"
            onClick={recenter}
            aria-label="Center map on current location"
          >
            Center
          </button>
          <div className="unit" role="group" aria-label="Base map style">
            <button
              type="button"
              aria-pressed={basemap === 'satellite'}
              onClick={() => setBasemap('satellite')}
            >
              Satellite
            </button>
            <button
              type="button"
              aria-pressed={basemap === 'dark'}
              onClick={() => setBasemap('dark')}
            >
              Dark
            </button>
          </div>
          <div className="unit" role="group" aria-label="Map overlay">
            <button
              type="button"
              aria-pressed={layer === 'radar'}
              onClick={() => setLayer('radar')}
            >
              Radar
            </button>
            <button
              type="button"
              aria-pressed={layer === 'temp'}
              onClick={() => setLayer('temp')}
            >
              Temperature
            </button>
          </div>
        </div>
      </div>

      <div className="map-frame">
        <div ref={containerRef} className="map-canvas" />
      </div>

      <div className="map-legend" aria-hidden="true">
        {layer === 'radar' ? (
          <>
            <span>Light</span>
            <div className="legend-bar radar-bar" />
            <span>Heavy</span>
          </>
        ) : (
          <>
            <span>{formatTemp(-10, unit)}</span>
            <div className="legend-bar temp-bar" />
            <span>{formatTemp(40, unit)}</span>
          </>
        )}
      </div>
    </section>
  );
}
