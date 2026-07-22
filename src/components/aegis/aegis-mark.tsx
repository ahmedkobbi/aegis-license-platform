'use client';

import { cn } from '@/lib/utils';

/**
 * Aegis shield mark — a Galaxy-style shield with a centered key slot.
 * Inline SVG (no external font/icon dependency) so it crisply scales
 * from 16px favicon to 96px sidebar brand.
 */
export function AegisMark({
  className,
  size = 32,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="aegisGrad" x1="6" y1="2" x2="42" y2="46" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2E96FF" />
          <stop offset="1" stopColor="#0074E4" />
        </linearGradient>
        <linearGradient id="aegisGradDark" x1="6" y1="2" x2="42" y2="46" gradientUnits="userSpaceOnUse">
          <stop stopColor="#67B3FF" />
          <stop offset="1" stopColor="#2E96FF" />
        </linearGradient>
      </defs>
      <path
        d="M24 2.5 6 9.4v13.6c0 11.6 7.7 19.2 18 22.5 10.3-3.3 18-10.9 18-22.5V9.4L24 2.5Z"
        fill="url(#aegisGrad)"
        className="dark:fill-[url(#aegisGradDark)]"
      />
      <path
        d="M24 7.5 11 12.4v10.6c0 9.2 5.8 15.4 13 18.1 7.2-2.7 13-8.9 13-18.1V12.4L24 7.5Z"
        fill="white"
        fillOpacity="0.12"
      />
      <circle cx="24" cy="19" r="3.4" fill="white" />
      <rect x="22.7" y="22" width="2.6" height="11" rx="1.3" fill="white" />
      <rect x="25.3" y="25" width="3.5" height="2" rx="1" fill="white" />
      <rect x="25.3" y="29" width="2.8" height="2" rx="1" fill="white" />
    </svg>
  );
}
