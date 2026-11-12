import { useId } from 'react';
import { getInitials } from './Avatar.jsx';

const SIZES = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-16 w-16 text-lg'
};

const TEXT_SIZES = {
  sm: '12',
  md: '14',
  lg: '17'
};

const PALETTES = [
  { background: '#EFF6FF', accent: '#2563EB' },
  { background: '#F5F7FB', accent: '#1D4ED8' },
  { background: '#EFF6FF', accent: '#D97706' },
  { background: '#F5F7FB', accent: '#2563EB' },
  { background: '#FFFFFF', accent: '#1D4ED8' },
  { background: '#EFF6FF', accent: '#172554' }
];

function hashString(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function getEmblemVariant(seed = '') {
  return hashString(String(seed)) % PALETTES.length;
}

function Pattern({ variant, accent }) {
  if (variant === 0) {
    return (
      <g stroke={accent} strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.32">
        <path d="M0 14l8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6" />
        <path d="M0 54l8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6" />
      </g>
    );
  }

  if (variant === 1) {
    return (
      <g stroke={accent} strokeWidth="2.5" fill="none" opacity="0.3">
        <rect x="21" y="21" width="22" height="22" transform="rotate(45 32 32)" />
        <rect x="12" y="12" width="40" height="40" transform="rotate(45 32 32)" />
        <rect x="3" y="3" width="58" height="58" transform="rotate(45 32 32)" />
      </g>
    );
  }

  if (variant === 2) {
    return (
      <g stroke={accent} strokeWidth="2.5" fill="none" opacity="0.3">
        <path d="M8 64a24 24 0 0 1 48 0" />
        <path d="M0 64a32 32 0 0 1 64 0" />
        <path d="M-8 64a40 40 0 0 1 80 0" />
      </g>
    );
  }

  if (variant === 3) {
    return (
      <g fill={accent} opacity="0.22">
        <path d="M0 0h14L0 14z" />
        <path d="M64 0H50l14 14z" />
        <path d="M0 64h14L0 50z" />
        <path d="M64 64H50l14-14z" />
        <path d="M32 0l7 10h-14z" />
        <path d="M32 64l7-10h-14z" />
      </g>
    );
  }

  if (variant === 4) {
    return (
      <g fill={accent} opacity="0.26">
        {[12, 28, 44, 56].flatMap((x) =>
          [12, 28, 44, 56].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" />)
        )}
      </g>
    );
  }

  return (
    <g stroke={accent} strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.3">
      <path d="M8 24l24-14 24 14" />
      <path d="M8 38l24-14 24 14" />
      <path d="M8 52l24-14 24 14" />
    </g>
  );
}

export default function GroupEmblem({ name = '', seed = name, src, label, size = 'md', className = '' }) {
  const rawId = useId();
  const clipId = `emblem-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const variant = getEmblemVariant(seed);
  const palette = PALETTES[variant];
  const sizeClasses = SIZES[size] || SIZES.md;

  if (src) {
    return (
      <img
        src={src}
        alt={label || ''}
        aria-hidden={label ? undefined : 'true'}
        loading="lazy"
        decoding="async"
        draggable="false"
        className={`shrink-0 rounded-2xl object-cover ring-1 ring-inset ring-line ${sizeClasses} ${className}`}
      />
    );
  }

  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : 'true'}
      className={`inline-flex shrink-0 items-center justify-center ${sizeClasses} ${className}`}
    >
      <svg viewBox="0 0 64 64" role="presentation" focusable="false" className="h-full w-full">
        <defs>
          <clipPath id={clipId}>
            <rect width="64" height="64" rx="16" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <rect width="64" height="64" fill={palette.background} />
          <Pattern variant={variant} accent={palette.accent} />
          <circle cx="32" cy="32" r="15" fill="#FFFFFF" opacity="0.9" />
          <text
            x="32"
            y="33"
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
            fontWeight="700"
            fontSize={TEXT_SIZES[size] || TEXT_SIZES.md}
            letterSpacing="-0.5"
            fill="#172554"
          >
            {getInitials(name)}
          </text>
        </g>
        <rect x="1" y="1" width="62" height="62" rx="15" fill="none" stroke="#E2E8F0" strokeWidth="2" />
      </svg>
    </span>
  );
}
