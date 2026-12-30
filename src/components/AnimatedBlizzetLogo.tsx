import React from 'react';

interface AnimatedBlizzetLogoProps {
  src: string;
  alt: string;
  className?: string;
  tone?: 'light' | 'dark';
}

/**
 * Renders the transparent Blizzet logo with a crisp, continuous 3D float/tilt loop
 * and a glossy ice-blue sheen clipped strictly to the logo's alpha silhouette
 * (zero background box, stays transparent on both light headers and dark footers).
 */
export const AnimatedBlizzetLogo: React.FC<AnimatedBlizzetLogoProps> = ({
  src,
  alt,
  className = 'h-10 sm:h-12',
  tone = 'light'
}) => {
  const maskStyle: React.CSSProperties = {
    WebkitMaskImage: `url("${src}")`,
    WebkitMaskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskImage: `url("${src}")`,
    maskSize: 'contain',
    maskRepeat: 'no-repeat',
    maskPosition: 'center'
  };

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        tone === 'dark' ? 'blizzet-logo-3d-dark' : 'blizzet-logo-3d'
      }`}
    >
      <img
        src={src}
        alt={alt}
        className={`${className} w-auto object-contain bg-transparent block`}
      />

      {/* Glossy light sweep clipped strictly to the transparent PNG silhouette */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={maskStyle}
      >
        <span
          className={`blizzet-logo-sheen absolute inset-y-[-20%] left-0 w-[46%] ${
            tone === 'dark'
              ? 'bg-gradient-to-r from-transparent via-sky-200/85 to-transparent'
              : 'bg-gradient-to-r from-transparent via-white/80 to-transparent'
          }`}
        />
      </span>
    </span>
  );
};
