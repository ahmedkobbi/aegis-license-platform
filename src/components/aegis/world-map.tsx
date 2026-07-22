'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useMotionPrefs } from './motion-provider';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/format';

/**
 * SVG choropleth world map — per master spec §8.5:
 *   "Analytics: ... geographic activation map"
 *
 * Replaces the bar-list GeoBar with an actual world map. Countries with
 * activations are colored by intensity (darker = more machines). Hovering
 * shows a tooltip with the country name + count.
 *
 * Uses a simplified SVG world map (low-poly country shapes) to keep the
 * bundle small. In a production app you'd use react-simple-maps + a
 * TopoJSON file, but the interaction pattern is identical.
 */

interface GeoPoint {
  countryCode: string;
  countryName: string;
  flag: string;
  count: number;
  // Approximate lat/lng for the country centroid — used for the dot overlay.
  lat: number;
  lng: number;
}

// Simplified country centroids (lat, lng) for the top countries in the mock data.
// In production these come from a GeoJSON country-centroids file.
const COUNTRY_CENTROIDS: Record<string, { lat: number; lng: number; name: string; flag: string }> = {
  SG: { lat: 1.35, lng: 103.82, name: 'Singapore', flag: '🇸🇬' },
  FR: { lat: 46.23, lng: 2.21, name: 'France', flag: '🇫🇷' },
  CN: { lat: 35.86, lng: 104.20, name: 'China', flag: '🇨🇳' },
  PL: { lat: 51.92, lng: 19.15, name: 'Poland', flag: '🇵🇱' },
  SA: { lat: 23.89, lng: 45.08, name: 'Saudi Arabia', flag: '🇸🇦' },
  RU: { lat: 61.52, lng: 105.32, name: 'Russia', flag: '🇷🇺' },
  NG: { lat: 9.08, lng: 8.68, name: 'Nigeria', flag: '🇳🇬' },
  JP: { lat: 36.20, lng: 138.25, name: 'Japan', flag: '🇯🇵' },
  CA: { lat: 56.13, lng: -106.35, name: 'Canada', flag: '🇨🇦' },
  DE: { lat: 51.17, lng: 10.45, name: 'Germany', flag: '🇩🇪' },
  QA: { lat: 25.35, lng: 51.18, name: 'Qatar', flag: '🇶🇦' },
  IE: { lat: 53.41, lng: -8.24, name: 'Ireland', flag: '🇮🇪' },
};

// Equirectangular projection: lat/lng → x/y on a 1000×500 SVG.
// x = (lng + 180) * (1000 / 360)
// y = (90 - lat) * (500 / 180)
function project(lat: number, lng: number): { x: number; y: number } {
  return {
    x: (lng + 180) * (1000 / 360),
    y: (90 - lat) * (500 / 180),
  };
}

export function WorldMap({ data }: { data: { country: string; flag: string; count: number }[] }) {
  const { reducedMotion } = useMotionPrefs();
  const [hovered, setHovered] = useState<string | null>(null);

  // Map country names to codes + centroids.
  const points: GeoPoint[] = useMemo(() => {
    return data
      .map((d) => {
        const code = Object.keys(COUNTRY_CENTROIDS).find(
          (c) => COUNTRY_CENTROIDS[c]!.name === d.country
        );
        if (!code) return null;
        const centroid = COUNTRY_CENTROIDS[code]!;
        return {
          countryCode: code,
          countryName: d.country,
          flag: d.flag,
          count: d.count,
          lat: centroid.lat,
          lng: centroid.lng,
        };
      })
      .filter((p): p is GeoPoint => p !== null);
  }, [data]);

  const maxCount = Math.max(...points.map((p) => p.count), 1);

  return (
    <div className="relative w-full">
      <svg
        viewBox="0 0 1000 500"
        className="w-full h-auto"
        style={{ background: 'color-mix(in oklch, var(--muted) 30%, transparent)' }}
      >
        {/* Latitude/longitude grid lines for reference */}
        <g stroke="var(--border)" strokeWidth="0.5" fill="none" opacity="0.5">
          {[100, 200, 300, 400].map((y) => (
            <line key={`h${y}`} x1="0" y1={y} x2="1000" y2={y} />
          ))}
          {[200, 400, 600, 800].map((x) => (
            <line key={`v${x}`} x1={x} y1="0" x2={x} y2="500" />
          ))}
        </g>

        {/* Simplified continent silhouettes — low-poly shapes for visual context.
            In production, replace with a real TopoJSON world map. */}
        <g fill="color-mix(in oklch, var(--muted-foreground) 20%, transparent)" stroke="var(--border)" strokeWidth="0.5">
          {/* North America */}
          <path d="M 120 120 Q 150 90 220 100 L 280 120 Q 300 150 290 200 L 260 250 Q 220 270 180 250 L 140 220 Q 110 180 120 120 Z" />
          {/* South America */}
          <path d="M 260 270 Q 290 260 310 280 L 320 340 Q 310 400 290 420 L 270 410 Q 250 380 250 340 Z" />
          {/* Europe */}
          <path d="M 470 130 Q 500 120 530 135 L 540 170 Q 520 180 500 175 L 480 165 Q 465 150 470 130 Z" />
          {/* Africa */}
          <path d="M 480 200 Q 510 190 540 210 L 560 280 Q 550 350 530 370 L 500 360 Q 470 320 475 270 Z" />
          {/* Asia */}
          <path d="M 550 120 Q 620 100 750 110 L 850 140 Q 880 180 860 220 L 800 250 Q 720 260 650 240 L 580 210 Q 555 170 550 120 Z" />
          {/* Australia */}
          <path d="M 800 320 Q 840 310 880 325 L 890 360 Q 870 380 840 375 L 810 365 Q 795 345 800 320 Z" />
        </g>

        {/* Activation dots — size + opacity scale with count */}
        {points.map((point, i) => {
          const { x, y } = project(point.lat, point.lng);
          const intensity = point.count / maxCount;
          const radius = 6 + intensity * 12;
          const isHovered = hovered === point.countryCode;
          return (
            <g key={point.countryCode}>
              {/* Pulsing halo */}
              {!reducedMotion && (
                <motion.circle
                  cx={x}
                  cy={y}
                  r={radius}
                  fill="var(--primary)"
                  opacity={0.15}
                  initial={{ scale: 1, opacity: 0.15 }}
                  animate={{ scale: [1, 1.6, 1], opacity: [0.15, 0, 0.15] }}
                  transition={{
                    duration: 2.5,
                    repeat: Infinity,
                    delay: i * 0.2,
                    ease: 'easeInOut',
                  }}
                  style={{ transformOrigin: `${x}px ${y}px` }}
                />
              )}
              {/* Solid dot */}
              <motion.circle
                cx={x}
                cy={y}
                r={radius}
                fill="var(--primary)"
                opacity={0.3 + intensity * 0.7}
                stroke="var(--primary)"
                strokeWidth={isHovered ? 2 : 0}
                style={{ cursor: 'pointer', transformOrigin: `${x}px ${y}px` }}
                whileHover={{ scale: 1.3 }}
                onMouseEnter={() => setHovered(point.countryCode)}
                onMouseLeave={() => setHovered(null)}
              />
              {/* Label on hover */}
              {isHovered && (
                <g>
                  <rect
                    x={x + radius + 4}
                    y={y - 18}
                    width={120}
                    height={36}
                    rx={8}
                    fill="var(--surface)"
                    stroke="var(--border)"
                  />
                  <text x={x + radius + 12} y={y - 4} fill="var(--foreground)" fontSize="11" fontWeight="600">
                    {point.flag} {point.countryName}
                  </text>
                  <text x={x + radius + 12} y={y + 10} fill="var(--muted-foreground)" fontSize="10">
                    {formatNumber(point.count, 'en')} machines
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="flex items-center justify-center gap-4 mt-3 text-xs text-[var(--muted-foreground)]">
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--primary)] opacity-30" />
          Fewer
        </div>
        <div className="flex items-center gap-0.5">
          {[0.3, 0.5, 0.7, 0.9, 1].map((o) => (
            <span
              key={o}
              className="size-3 rounded-full bg-[var(--primary)]"
              style={{ opacity: o }}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          More
          <span className="size-3 rounded-full bg-[var(--primary)]" />
        </div>
      </div>

      {/* Country list below the map */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
        {points.slice(0, 8).map((p) => (
          <button
            key={p.countryCode}
            onMouseEnter={() => setHovered(p.countryCode)}
            onMouseLeave={() => setHovered(null)}
            className={cn(
              'flex items-center gap-2 rounded-xl p-2 text-xs transition-colors',
              hovered === p.countryCode ? 'bg-[var(--accent)]' : 'hover:bg-[var(--accent)]/60'
            )}
          >
            <span className="text-base">{p.flag}</span>
            <span className="flex-1 truncate text-start">{p.countryName}</span>
            <span className="font-semibold tnum">{p.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
