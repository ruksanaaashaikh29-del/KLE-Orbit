import { useState } from 'react';
import { CLIENT_CONFIG } from '../config/index.ts';

export interface BrandMarkProps {
  inverted?: boolean;
  logoSrc?: string | null;
  logoAlt?: string;
}

/**
 * Brand wordmark & official logo slot.
 * Renders the exact supplied KLE logo image without redrawing or altering it.
 * When no official logo file has been supplied yet, displays only the clean
 * text wordmark rather than inventing a replacement emblem.
 */
export function BrandMark({
  inverted = false,
  logoSrc = CLIENT_CONFIG.officialLogoUrl,
  logoAlt = 'KLE official logo',
}: BrandMarkProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const showLogoImage = Boolean(logoSrc) && !imageFailed;

  return (
    <span className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap">
      {showLogoImage && (
        <img
          src={logoSrc!}
          alt={logoAlt}
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="h-8 w-auto shrink-0 object-contain"
        />
      )}
      <span
        className={`text-[1.15rem] font-extrabold tracking-[-0.02em] whitespace-nowrap transition-colors duration-200 ${
          inverted ? 'text-kle-white' : 'text-kle-navy'
        }`}
      >
        KLE Connect
      </span>
    </span>
  );
}
