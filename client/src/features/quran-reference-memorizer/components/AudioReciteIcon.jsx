import React from "react";

/**
 * Matching PDF-Style SVG Audio Recitation Icon
 * Mirrors PdfFileIcon proportions (100x118 viewBox, rounded sheet + folded top-right dog-ear)
 * with a crisp emerald-teal speaker/waveform emblem and bold "AUDIO" (or "LIVE" when playing) banner.
 */
export function AudioReciteIcon({
  size = 42,
  width,
  height,
  isPlaying = false,
  className = "",
  style = {},
  ...props
}) {
  const h = height || size;
  const w = width || Math.round((h * 100) / 118);

  const accent = isPlaying ? "#059669" : "#0D9488";
  const accentLight = isPlaying ? "#ECFDF5" : "#E6F7F5";
  const foldColor = isPlaying ? "#A7F3D0" : "#C7E8E4";

  return (
    <svg
      viewBox="0 0 100 118"
      width={w}
      height={h}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        flexShrink: 0,
        filter: isPlaying ? "drop-shadow(0 0 8px rgba(5, 150, 105, 0.45))" : undefined,
        ...style,
      }}
      aria-hidden="true"
      {...props}
    >
      {/* Base Sheet with rounded corners & top-right diagonal fold */}
      <path
        d="M 10 0
           L 72 0
           L 100 28
           L 100 108
           A 10 10 0 0 1 90 118
           L 10 118
           A 10 10 0 0 1 0 108
           L 0 10
           A 10 10 0 0 1 10 0 Z"
        fill={accentLight}
      />

      {/* Top-right corner fold flap (dog-ear) */}
      <path
        d="M 72 0
           L 72 28
           L 100 28 Z"
        fill={foldColor}
      />
      <line x1="72" y1="0" x2="72" y2="28" stroke={accent} strokeOpacity="0.25" strokeWidth="0.9" />
      <line x1="72" y1="28" x2="100" y2="28" stroke={accent} strokeOpacity="0.25" strokeWidth="0.9" />

      {/* Crisp Speaker + Sound Waves Emblem */}
      <g transform="translate(0, 2)">
        {/* Speaker cone */}
        <path
          d="M 22 38
             L 34 38
             L 50 24
             L 50 62
             L 34 48
             L 22 48
             A 4 4 0 0 1 18 44
             L 18 42
             A 4 4 0 0 1 22 38 Z"
          fill={accent}
        />

        {/* Inner sound arc */}
        <path
          d="M 59 34 C 65 39, 65 47, 59 52"
          fill="none"
          stroke={accent}
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Outer sound arc */}
        <path
          d="M 69 26 C 79 35, 79 51, 69 60"
          fill="none"
          stroke={accent}
          strokeWidth="5"
          strokeLinecap="round"
          strokeOpacity={isPlaying ? "1" : "0.75"}
        />
      </g>

      {/* Bottom Banner matching PDF icon */}
      <path
        d="M 0 80
           L 100 80
           L 100 108
           A 10 10 0 0 1 90 118
           L 10 118
           A 10 10 0 0 1 0 108 Z"
        fill={accent}
      />

      {/* Bold White Label */}
      <text
        x="50"
        y="106"
        fill="#FFFFFF"
        fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
        fontSize="21"
        fontWeight="900"
        letterSpacing="0.8"
        textAnchor="middle"
      >
        {isPlaying ? "PLAY" : "AUDIO"}
      </text>
    </svg>
  );
}

export default AudioReciteIcon;
