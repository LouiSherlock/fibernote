"use client";

/**
 * Decorative artwork for the login screen's brand panel: a stack of note
 * cards, a floating tag, and a search glyph, drawn with the accent token so it
 * follows the active theme in both light and dark mode.
 */
export function BrandIllustration() {
  return (
    <svg
      viewBox="0 0 320 220"
      role="presentation"
      aria-hidden="true"
      className="h-auto w-full text-accent"
    >
      {/* Soft accent glow behind the cards */}
      <circle cx="202" cy="102" r="94" fill="currentColor" opacity="0.05" />
      <circle cx="74" cy="168" r="52" fill="currentColor" opacity="0.04" />

      {/* Back card */}
      <rect
        x="110"
        y="24"
        width="136"
        height="116"
        rx="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity="0.2"
      />

      {/* Front card */}
      <rect
        x="86"
        y="44"
        width="136"
        height="116"
        rx="16"
        fill="currentColor"
        fillOpacity="0.05"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.45"
      />

      {/* Card content: a title bar and three text lines */}
      <rect
        x="104"
        y="62"
        width="56"
        height="7"
        rx="3.5"
        fill="currentColor"
        fillOpacity="0.3"
      />
      <circle cx="196" cy="65" r="5" fill="currentColor" fillOpacity="0.18" />
      <rect
        x="104"
        y="82"
        width="96"
        height="5"
        rx="2.5"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <rect
        x="104"
        y="94"
        width="88"
        height="5"
        rx="2.5"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <rect
        x="104"
        y="106"
        width="68"
        height="5"
        rx="2.5"
        fill="currentColor"
        fillOpacity="0.14"
      />

      {/* Pencil resting on the card */}
      <g transform="rotate(38 251 130)" opacity="0.42">
        <rect
          x="244"
          y="100"
          width="14"
          height="40"
          rx="6"
          fill="currentColor"
          fillOpacity="0.08"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <line
          x1="244"
          y1="112"
          x2="258"
          y2="112"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeOpacity="0.6"
        />
        <path
          d="M244 140 L251 156 L258 140 Z"
          fill="currentColor"
          fillOpacity="0.28"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </g>

      {/* Floating tag chip */}
      <g className="login-art-float" opacity="0.32">
        <rect
          x="26"
          y="58"
          width="64"
          height="28"
          rx="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <circle cx="42" cy="72" r="3.5" fill="currentColor" />
        <rect
          x="52"
          y="69"
          width="26"
          height="6"
          rx="3"
          fill="currentColor"
          fillOpacity="0.5"
        />
      </g>

      {/* Floating search glyph */}
      <g className="login-art-float login-art-float--slow" opacity="0.38">
        <circle
          cx="248"
          cy="176"
          r="15"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <line
          x1="259"
          y1="187"
          x2="270"
          y2="198"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>

      {/* Sparkles */}
      <path
        d="M276 52 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3 z"
        fill="currentColor"
        opacity="0.22"
      />
      <path
        d="M62 108 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 z"
        fill="currentColor"
        opacity="0.16"
      />

      {/* Dashed arc tying the card to the search glyph */}
      <path
        d="M96 172 C 128 196, 196 196, 228 172"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="4 7"
        strokeLinecap="round"
        opacity="0.16"
      />
    </svg>
  );
}
