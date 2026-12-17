import React, { useState } from 'react';

export function ScallopWaveDivider({
  fill = '#FDF8F2',
  flip = false,
  height = 34,
  className = '',
}: {
  fill?: string;
  flip?: boolean;
  height?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={className}
      style={{
        width: '100%',
        lineHeight: 0,
        overflow: 'hidden',
        transform: flip ? 'rotate(180deg)' : undefined,
      }}
    >
      <svg
        viewBox="0 0 1440 56"
        preserveAspectRatio="none"
        style={{ display: 'block', width: '100%', height: `${height}px` }}
      >
        <path
          fill={fill}
          d="M0,26 C60,56 120,0 180,26 C240,56 300,0 360,26 C420,56 480,0 540,26 C600,56 660,0 720,26 C780,56 840,0 900,26 C960,56 1020,0 1080,26 C1140,56 1200,0 1260,26 C1320,56 1380,0 1440,26 L1440,56 L0,56 Z"
        />
      </svg>
    </div>
  );
}

export function EditorialCurvyRibbon({
  phrases,
  strokeColor = '#FFF9F2',
  textColor = '#1B1A19',
  idSuffix = 'hero',
  className = 'hidden sm:block',
}: {
  phrases: string[];
  strokeColor?: string;
  textColor?: string;
  idSuffix?: string;
  className?: string;
}) {
  const pathId = `fest-ribbon-path-${idSuffix}`;
  const ribbonText = phrases.filter(Boolean).join('   •   ');
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 1200 270"
      preserveAspectRatio="none"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 1,
      }}
    >
      <defs>
        <path
          id={pathId}
          d="M -30 220 C 120 220, 120 120, 210 75 C 310 28, 390 128, 505 88 C 630 44, 710 18, 825 90 C 930 156, 1045 142, 1230 112"
          fill="none"
        />
      </defs>
      <use
        href={`#${pathId}`}
        stroke={strokeColor}
        strokeWidth="30"
        strokeLinecap="round"
        opacity="0.95"
      />
      <text
        fill={textColor}
        fontSize="13.5"
        fontWeight="700"
        letterSpacing="0.04em"
        dy="4.5"
      >
        <textPath href={`#${pathId}`} startOffset="3%">
          {ribbonText}
        </textPath>
      </text>
    </svg>
  );
}

export function EditorialImageFrame({
  src,
  alt,
  fallbackTitle,
  fallbackAccent = '#F06A8A',
  className = '',
  style,
}: {
  src?: string | null;
  alt: string;
  fallbackTitle?: string;
  fallbackAccent?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={className}
        style={{
          ...style,
          background: `linear-gradient(135deg, ${fallbackAccent}30 0%, #FCD91944 52%, #B1D57750 100%)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 18,
          textAlign: 'center',
        }}
      >
        <span
          style={{
            fontWeight: 700,
            fontSize: 14,
            color: '#1B1A19',
          }}
        >
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      style={style}
    />
  );
}
