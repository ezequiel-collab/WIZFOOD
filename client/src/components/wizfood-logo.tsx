import { useState } from 'react';
import { useBranding } from '@/hooks/use-branding';
import defaultLogo from '@assets/wizfood_logo_1773441646604.png';

interface WizfoodLogoProps {
  size?: 'sm' | 'lg';
  className?: string;
  overrideLogoUrl?: string | null;
}

export function WizfoodLogo({ size = 'sm', className = '', overrideLogoUrl }: WizfoodLogoProps) {
  const { logoUrl: brandingLogoUrl } = useBranding();
  const [imgError, setImgError] = useState(false);

  const effectiveUrl = (!imgError && overrideLogoUrl) ? overrideLogoUrl : brandingLogoUrl;
  const isCustomLogo = !!effectiveUrl;
  const logoSrc = effectiveUrl || defaultLogo;

  if (size === 'lg') {
    return (
      <div className={`mx-auto flex items-center justify-center ${isCustomLogo ? 'w-16 h-16 rounded-2xl' : 'w-48 h-14'} ${className}`} data-testid="wizfood-logo-lg">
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
    <div className={`flex items-center justify-center shrink-0 ${isCustomLogo ? 'w-8 h-8 rounded-lg' : 'w-28 h-7'} ${className}`} data-testid="wizfood-logo-sm">
      <img
        src={logoSrc}
        alt="WizFood"
        className={`object-contain ${isCustomLogo ? 'w-full h-full rounded-lg' : 'max-w-full max-h-full'}`}
        onError={() => setImgError(true)}
      />
    </div>
  );
}
