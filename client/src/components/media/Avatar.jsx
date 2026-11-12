import { useEffect, useState } from 'react';

const SIZES = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-16 w-16 text-lg'
};

const TONES = [
  'bg-brand-soft text-brand-strong ring-brand-border',
  'bg-warning/10 text-warning-strong ring-warning/20',
  'bg-success/10 text-success-strong ring-success/20',
  'bg-canvas text-navy ring-line',
  'bg-brand text-white ring-brand',
  'bg-navy text-white ring-navy'
];

function hashString(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';

  const firstCharacters = Array.from(parts[0]);
  const first = firstCharacters[0] || '';
  const last = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] || '' : '';

  if (!last) {
    return (first + (firstCharacters[1] || '')).toUpperCase();
  }

  return (first + last).toUpperCase();
}

export function getAvatarTone(name = '') {
  return TONES[hashString(String(name)) % TONES.length];
}

export default function Avatar({ name = '', src, alt = '', size = 'md', className = '' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const decorative = !alt;
  const sizeClasses = SIZES[size] || SIZES.md;
  const baseClasses = `inline-flex shrink-0 items-center justify-center rounded-full font-bold uppercase leading-none ring-1 ring-inset ${sizeClasses} ${className}`;

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        aria-hidden={decorative ? 'true' : undefined}
        loading="lazy"
        decoding="async"
        draggable="false"
        onError={() => setFailed(true)}
        className={`rounded-full object-cover ring-1 ring-inset ring-line ${sizeClasses} ${className}`}
      />
    );
  }

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : alt}
      aria-hidden={decorative ? 'true' : undefined}
      className={`${baseClasses} ${getAvatarTone(name)}`}
    >
      {getInitials(name)}
    </span>
  );
}
