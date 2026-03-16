import { useState } from 'react';
import { useBranding } from '@/hooks/use-branding';
import defaultLogo from '@assets/Gemini_Generated_Image_aassyraassyraass_1773519946469.png';

interface WizfoodLogoProps {
  size?: 'sm' | 'lg' | 'hero';
  className?: string;
  overrideLogoUrl?: string | null;
}

export function WizfoodLogo({ size = 'sm', className = '', overrideLogoUrl }: WizfoodLogoProps) {
  const { logoUrl: brandingLogoUrl } = useBranding();
  const [imgError, setImgError] = useState(false);

  const effectiveUrl = (!imgError && overrideLogoUrl) ? overrideLogoUrl : brandingLogoUrl;
  const isCustomLogo = !!effectiveUrl;
  const logoSrc = effectiveUrl || defaultLogo;

  if (size === 'hero') {
    return (
      <div className={`flex items-center justify-center ${className}`} data-testid="wizfood-logo-hero">
        <img
          src={isCustomLogo ? logoSrc : defaultLogo}
          alt="WizFood"
          className={`object-contain ${isCustomLogo ? 'h-14 w-14 rounded-2xl' : 'h-16 w-auto max-w-[280px]'}`}
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  if (size === 'lg') {
    return (
      <div className={`mx-auto flex items-center justify-center ${isCustomLogo ? 'w-16 h-16 rounded-2xl' : 'w-64 h-14'} ${className}`} data-testid="wizfood-logo-lg">
        <img
          src={logoSrc}
          alt="WizFood"
          className={`object-contain ${isCustomLogo ? 'w-full h-full rounded-2xl' : 'max-w-full max-h-full'}`}
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center shrink-0 ${isCustomLogo ? 'w-8 h-8 rounded-lg' : 'h-8 w-auto'} ${className}`} data-testid="wizfood-logo-sm">
      <img
        src={logoSrc}
        alt="WizFood"
        className={`object-contain ${isCustomLogo ? 'w-full h-full rounded-lg' : 'h-full w-auto'}`}
        onError={() => setImgError(true)}
      />
    </div>
  );
}
