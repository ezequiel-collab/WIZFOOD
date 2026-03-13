import { useState } from 'react';
import { useBranding } from '@/hooks/use-branding';
import defaultLogo from '@assets/2d2c3de3-a0a2-42cc-88f8-289efb4f29b1_1773440029034.jpeg';

interface WizfoodLogoProps {
  size?: 'sm' | 'lg';
  className?: string;
  overrideLogoUrl?: string | null;
}

export function WizfoodLogo({ size = 'sm', className = '', overrideLogoUrl }: WizfoodLogoProps) {
  const { logoUrl: brandingLogoUrl } = useBranding();
  const [imgError, setImgError] = useState(false);

  const effectiveUrl = (!imgError && overrideLogoUrl) ? overrideLogoUrl : brandingLogoUrl;
  const logoSrc = effectiveUrl || defaultLogo;

  if (size === 'lg') {
    return (
      <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${className}`} data-testid="wizfood-logo-lg">
        <img
          src={logoSrc}
          alt="WizFood"
          className="w-full h-full object-contain rounded-2xl"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  return (
    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${className}`} data-testid="wizfood-logo-sm">
      <img
        src={logoSrc}
        alt="WizFood"
        className="w-full h-full object-contain rounded-lg"
        onError={() => setImgError(true)}
      />
    </div>
  );
}
