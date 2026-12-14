import React from 'react';

interface RiverBackgroundProps {
  intense?: boolean;
}

export const RiverBackground: React.FC<RiverBackgroundProps> = ({ intense = false }) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Base ambient water gradient — adaptive for Light & Dark modes */}
      <div
        className="absolute inset-0 transition-colors duration-500
          bg-gradient-to-b from-[#eaf3f6] via-[#dcebf1] to-[#cbe0ea]
          dark:from-[#061016] dark:via-[#081a24] dark:to-[#0a2330]"
      />

      {/* Soft sunlight / moonlight reflection ribbon */}
      <div
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[140%] h-[42vh] rounded-full blur-3xl
          bg-gradient-to-r from-sky-200/45 via-teal-100/50 to-cyan-200/40
          dark:from-sky-900/20 dark:via-teal-900/25 dark:to-cyan-900/20"
      />

      {/* Animated River Current Layer 1 (Deep Slow Flow) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="animate-river-slow absolute -left-[6%] top-0 h-full w-[112%]"
      >
        <defs>
          <linearGradient id="riverWave1Light" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0e6ba8" stopOpacity={intense ? '0.16' : '0.09'} />
            <stop offset="50%" stopColor="#1b7f6e" stopOpacity={intense ? '0.20' : '0.11'} />
            <stop offset="100%" stopColor="#0e6ba8" stopOpacity={intense ? '0.14' : '0.08'} />
          </linearGradient>
          <linearGradient id="riverWave1Dark" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3898d4" stopOpacity={intense ? '0.22' : '0.12'} />
            <stop offset="50%" stopColor="#38b29d" stopOpacity={intense ? '0.24' : '0.14'} />
            <stop offset="100%" stopColor="#1e6091" stopOpacity={intense ? '0.18' : '0.10'} />
          </linearGradient>
        </defs>
        <path
          d="M0,420 C240,360 460,490 720,430 C980,370 1200,480 1440,415 L1440,900 L0,900 Z"
          className="fill-[url(#riverWave1Light)] dark:fill-[url(#riverWave1Dark)]"
        />
      </svg>

      {/* Animated River Current Layer 2 (Mid-Stream Counter Flow) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="animate-river-reverse absolute -left-[6%] top-0 h-full w-[112%]"
      >
        <defs>
          <linearGradient id="riverWave2Light" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1b7f6e" stopOpacity={intense ? '0.15' : '0.08'} />
            <stop offset="50%" stopColor="#2894b8" stopOpacity={intense ? '0.18' : '0.10'} />
            <stop offset="100%" stopColor="#1b7f6e" stopOpacity={intense ? '0.14' : '0.07'} />
          </linearGradient>
          <linearGradient id="riverWave2Dark" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1b7f6e" stopOpacity={intense ? '0.20' : '0.11'} />
            <stop offset="50%" stopColor="#3898d4" stopOpacity={intense ? '0.22' : '0.12'} />
            <stop offset="100%" stopColor="#0f4c5c" stopOpacity={intense ? '0.18' : '0.10'} />
          </linearGradient>
        </defs>
        <path
          d="M0,560 C280,500 540,630 820,555 C1090,485 1270,595 1440,545 L1440,900 L0,900 Z"
          className="fill-[url(#riverWave2Light)] dark:fill-[url(#riverWave2Dark)]"
        />
      </svg>

      {/* Animated River Shimmer Lines (Surface Ripples) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="animate-river-shimmer absolute -left-[8%] top-0 h-full w-[116%]"
      >
        <path
          d="M-60,310 Q320,275 680,315 T1480,305"
          fill="none"
          strokeWidth="2.5"
          className="stroke-white/45 dark:stroke-sky-300/20"
        />
        <path
          d="M-40,505 Q380,465 760,515 T1500,495"
          fill="none"
          strokeWidth="2"
          className="stroke-white/40 dark:stroke-teal-300/20"
        />
        <path
          d="M-80,685 Q340,645 740,695 T1490,675"
          fill="none"
          strokeWidth="2.5"
          className="stroke-white/50 dark:stroke-sky-200/15"
        />
      </svg>

      {/* Soft readability veil so text always maintains high contrast */}
      <div
        className={`absolute inset-0 transition-colors duration-500 ${
          intense
            ? 'bg-white/20 dark:bg-slate-950/25'
            : 'bg-white/45 dark:bg-slate-950/55'
        }`}
      />
    </div>
  );
};
