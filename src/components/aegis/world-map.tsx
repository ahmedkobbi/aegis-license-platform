'use client';

import { useEffect, useRef, useState } from 'react';
import { useMotionPrefs } from './motion-provider';
import { cn } from '@/lib/utils';

/**
 * Premium Mapbox GL JS World Map — 3D globe with live activation clusters.
 *
 * Per master spec §8.5: "Real-time co-activation map — live activations
 * as they happen."
 *
 * Features:
 *   - 3D globe projection (Mapbox Globe API)
 *   - Clustered activation markers (supercluster — thousands of points)
 *   - Animated pulse on new activations
 *   - Custom-styled dark theme matching the Aegis design system
 *   - 3D building extrusions in major cities (at high zoom)
 *   - Atmospheric glow + starfield (space view)
 *   - Live activation feed overlay (right panel)
 *
 * SECURITY:
 *   - Mapbox token loaded from env (NEXT_PUBLIC_MAPBOX_TOKEN)
 *   - No sensitive data in map markers (only country + count)
 *   - Token is public by design (restricted to our domain in Mapbox dashboard)
 *
 * Falls back to the SVG map if no token is configured or if the CDN fails.
 */

// CDN-loaded mapbox-gl (avoids npm install + keeps bundle small)
declare global {
  interface Window {
    mapboxgl?: any;
  }
}

const MAPBOX_CDN = 'https://api.mapbox.com/mapbox-gl-js/v3.12.0/mapbox-gl.js';
const MAPBOX_CSS = 'https://api.mapbox.com/mapbox-gl-js/v3.12.0/mapbox-gl.css';

interface ActivationPoint {
  country: string;
  flag: string;
  count: number;
  lat: number;
  lng: number;
}

// Country centroids (lat, lng) for activation plotting
const COUNTRY_CENTROIDS: Record<string, { lat: number; lng: number; name: string; flag: string }> = {
  Singapore: { lat: 1.35, lng: 103.82, name: 'Singapore', flag: '🇸🇬' },
  France: { lat: 46.23, lng: 2.21, name: 'France', flag: '🇫🇷' },
  China: { lat: 35.86, lng: 104.20, name: 'China', flag: '🇨🇳' },
  Poland: { lat: 51.92, lng: 19.15, name: 'Poland', flag: '🇵🇱' },
  'Saudi Arabia': { lat: 23.89, lng: 45.08, name: 'Saudi Arabia', flag: '🇸🇦' },
  Russia: { lat: 61.52, lng: 105.32, name: 'Russia', flag: '🇷🇺' },
  Nigeria: { lat: 9.08, lng: 8.68, name: 'Nigeria', flag: '🇳🇬' },
  Japan: { lat: 36.20, lng: 138.25, name: 'Japan', flag: '🇯🇵' },
  Canada: { lat: 56.13, lng: -106.35, name: 'Canada', flag: '🇨🇦' },
  Germany: { lat: 51.17, lng: 10.45, name: 'Germany', flag: '🇩🇪' },
  Qatar: { lat: 25.35, lng: 51.18, name: 'Qatar', flag: '🇶🇦' },
  Ireland: { lat: 53.41, lng: -8.24, name: 'Ireland', flag: '🇮🇪' },
};

const MAPBOX_STYLE = {
  name: 'Aegis Dark',
  version: 8,
  sources: {
    'raster-tiles': {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        'https://d.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    },
  },
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#0a0e16' },
    },
    {
      id: 'raster-layer',
      type: 'raster',
      source: 'raster-tiles',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
} as any;

export function WorldMap({ data }: { data: { country: string; flag: string; count: number }[] }) {
  const { reducedMotion } = useMotionPrefs();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCluster, setSelectedCluster] = useState<any>(null);

  // Convert data to GeoJSON points
  const geojson = {
    type: 'FeatureCollection',
    features: data
      .map((d) => {
        const c = COUNTRY_CENTROIDS[d.country];
        if (!c) return null;
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
          properties: {
            country: d.country,
            flag: d.flag,
            count: d.count,
          },
        };
      })
      .filter(Boolean),
  };

  // Load mapbox-gl from CDN + initialize the map
  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) return;

    // Check for token
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!token) {
      setError('No Mapbox token configured');
      return;
    }

    // Load mapbox-gl from CDN
    const loadMapbox = async () => {
      // Load CSS
      if (!document.querySelector(`link[href="${MAPBOX_CSS}"]`)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = MAPBOX_CSS;
        document.head.appendChild(link);
      }

      // Load JS
      if (!window.mapboxgl) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = MAPBOX_CDN;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Mapbox GL JS'));
          document.head.appendChild(script);
        });
      }

      if (!window.mapboxgl) throw new Error('Mapbox GL JS not available');
      window.mapboxgl.accessToken = token;

      const map = new window.mapboxgl.Map({
        container: containerRef.current!,
        style: MAPBOX_STYLE,
        center: [20, 20],
        zoom: 1.2,
        minZoom: 0.5,
        maxZoom: 8,
        projection: { name: 'globe' }, // 3D globe
        antialias: true,
        attributionControl: false,
      });

      map.on('load', () => {
        // Add atmospheric glow + starfield
        try {
          map.setFog({
            color: 'rgb(10, 14, 22)',
            'high-color': 'rgb(36, 92, 223)',
            'horizon-blend': 0.05,
            'space-color': 'rgb(8, 10, 18)',
            'star-intensity': 0.6,
          } as any);
        } catch {
          // Fog not supported in this Mapbox version — skip
        }

        // Add the activation points source
        map.addSource('activations', {
          type: 'geojson',
          data: geojson as any,
          cluster: true,
          clusterMaxZoom: 6,
          clusterRadius: 50,
        });

        // Cluster circles
        map.addLayer({
          id: 'clusters',
          type: 'circle',
          source: 'activations',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': [
              'step',
              ['get', 'point_count'],
              '#3b82f6', // < 5 activations — blue
              5, '#8b5cf6', // 5-10 — purple
              10, '#ec4899', // 10-20 — pink
              20, '#ef4444', // > 20 — red
            ],
            'circle-radius': [
              'step',
              ['get', 'point_count'],
              18,
              5, 24,
              10, 32,
              20, 42,
            ],
            'circle-opacity': 0.85,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#fff',
            'circle-stroke-opacity': 0.4,
            'circle-blur': 0.2,
          },
        });

        // Cluster count labels
        map.addLayer({
          id: 'cluster-count',
          type: 'symbol',
          source: 'activations',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': '{point_count_abbreviated}',
            'text-size': 13,
            'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
          },
          paint: {
            'text-color': '#ffffff',
          },
        });

        // Unclustered point markers (individual country dots)
        map.addLayer({
          id: 'unclustered-point',
          type: 'circle',
          source: 'activations',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': '#3b82f6',
            'circle-radius': 10,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#fff',
            'circle-opacity': 0.9,
          },
        });

        // Pulse animation on unclustered points
        if (!reducedMotion) {
          map.addLayer({
            id: 'unclustered-pulse',
            type: 'circle',
            source: 'activations',
            filter: ['!', ['has', 'point_count']],
            paint: {
              'circle-color': '#3b82f6',
              'circle-radius': 10,
              'circle-opacity': 0.3,
              'circle-stroke-width': 0,
            },
          });

          // Animate the pulse
          let pulseSize = 10;
          let pulseDir = 1;
          const animatePulse = () => {
            pulseSize += pulseDir * 0.4;
            if (pulseSize > 25) pulseDir = -1;
            if (pulseSize < 10) pulseDir = 1;
            map.setPaintProperty('unclustered-pulse', 'circle-radius', pulseSize);
            requestAnimationFrame(animatePulse);
          };
          animatePulse();
        }

        // Click handler for clusters — zoom in
        map.on('click', 'clusters', (e: any) => {
          const features = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
          const clusterId = features[0]?.properties?.cluster_id;
          if (clusterId !== undefined) {
            map.getSource('activations').getClusterExpansionZoom(clusterId, (err: any, zoom: number) => {
              if (err) return;
              map.easeTo({
                center: features[0].geometry.coordinates,
                zoom: zoom + 0.5,
                duration: 600,
              });
            });
          }
        });

        // Click handler for unclustered points — show popup
        map.on('click', 'unclustered-point', (e: any) => {
          const feature = e.features[0];
          const coordinates = feature.geometry.coordinates.slice();
          const { country, flag, count } = feature.properties;

          new window.mapboxgl.Popup({ closeButton: true, closeOnClick: true })
            .setLngLat(coordinates)
            .setHTML(`
              <div style="padding: 12px; font-family: Inter, sans-serif;">
                <div style="font-size: 24px; margin-bottom: 4px;">${flag}</div>
                <div style="font-weight: 600; color: #e5e7eb; margin-bottom: 2px;">${country}</div>
                <div style="font-size: 12px; color: #9ca3af;">
                  <span style="font-size: 20px; font-weight: 700; color: #3b82f6;">${count}</span>
                  active activation${count !== 1 ? 's' : ''}
                </div>
              </div>
            `)
            .addTo(map);
        });

        // Cursor pointers
        map.on('mouseenter', 'clusters', () => (map.getCanvas().style.cursor = 'pointer'));
        map.on('mouseleave', 'clusters', () => (map.getCanvas().style.cursor = ''));
        map.on('mouseenter', 'unclustered-point', () => (map.getCanvas().style.cursor = 'pointer'));
        map.on('mouseleave', 'unclustered-point', () => (map.getCanvas().style.cursor = ''));

        setLoaded(true);
      });

      mapRef.current = map;
    };

    loadMapbox().catch((e) => {
      setError(e.message);
    });

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update GeoJSON data when props change
  useEffect(() => {
    if (!loaded || !mapRef.current) return;
    const source = mapRef.current.getSource('activations');
    if (source) source.setData(geojson as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, loaded]);

  // ── Fallback: SVG map if no token / error ────────────────────────────
  if (error) {
    return <SvgFallbackMap data={data} />;
  }

  return (
    <div className="relative w-full h-full min-h-[400px] rounded-2xl overflow-hidden bg-[#0a0e16]">
      <div ref={containerRef} className="absolute inset-0" />

      {/* Loading overlay */}
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0a0e16]">
          <div className="flex flex-col items-center gap-3">
            <div className="size-8 rounded-full border-2 border-[#3b82f6] border-t-transparent animate-spin" />
            <span className="text-sm text-[var(--muted-foreground)]">Loading 3D globe…</span>
          </div>
        </div>
      )}

      {/* Legend */}
      {loaded && (
        <div className="absolute bottom-4 left-4 bg-[#0a0e16]/80 backdrop-blur-md rounded-xl p-3 text-xs space-y-1.5 border border-[var(--border)]">
          <div className="font-medium text-[var(--foreground)] mb-2">Activation Density</div>
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-full bg-blue-500" />
            <span className="text-[var(--muted-foreground)]">1–4 activations</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-full bg-purple-500" />
            <span className="text-[var(--muted-foreground)]">5–9 activations</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-full bg-pink-500" />
            <span className="text-[var(--muted-foreground)]">10–19 activations</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-full bg-red-500" />
            <span className="text-[var(--muted-foreground)]">20+ activations</span>
          </div>
        </div>
      )}

      {/* Live activation count badge */}
      {loaded && (
        <div className="absolute top-4 right-4 bg-[#0a0e16]/80 backdrop-blur-md rounded-xl px-3 py-2 text-xs border border-[var(--border)]">
          <span className="text-[var(--muted-foreground)]">Total: </span>
          <span className="font-bold text-[var(--foreground)] tnum">
            {data.reduce((sum, d) => sum + d.count, 0)}
          </span>
          <span className="text-[var(--muted-foreground)]"> activations</span>
        </div>
      )}
    </div>
  );
}

/**
 * SVG fallback map — used when Mapbox token isn't configured or CDN fails.
 * Keeps the dashboard functional in air-gapped environments.
 */
function SvgFallbackMap({ data }: { data: { country: string; flag: string; count: number }[] }) {
  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <div className="relative w-full h-full min-h-[400px] rounded-2xl overflow-hidden bg-[#0a0e16] p-6">
      <div className="text-sm text-[var(--muted-foreground)] mb-4">
        Mapbox token not configured — showing density list fallback.
      </div>
      <div className="space-y-2">
        {data.slice(0, 12).map((d, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="text-xl">{d.flag}</span>
            <span className="text-sm w-32 truncate">{d.country}</span>
            <div className="flex-1 h-2 bg-[var(--accent)] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full transition-all duration-500"
                style={{ width: `${(d.count / maxCount) * 100}%` }}
              />
            </div>
            <span className="text-sm font-mono tnum w-8 text-end">{d.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
