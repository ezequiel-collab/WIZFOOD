import { Activity } from 'lucide-react';
import { useState } from 'react';
import { useBranding } from '@/hooks/use-branding';

interface WizfoodLogoProps {
  size?: 'sm' | 'lg';
  className?: string;
  overrideLogoUrl?: string | null;
}

export function WizfoodLogo({ size = 'sm', className = '', overrideLogoUrl }: WizfoodLogoProps) {
  const { logoUrl: brandingLogoUrl } = useBranding();
  const [imgError, setImgError] = useState(false);

  const effectiveUrl = (!imgError && overrideLogoUrl) ? overrideLogoUrl : brandingLogoUrl;

  if (size === 'lg') {
    return (
      <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${effectiveUrl ? '' : 'bg-primary/20 text-primary'} ${className}`} data-testid="wizfood-logo-lg">
        {effectiveUrl ? (
          <img
            src={effectiveUrl}
            alt="Logo"
            className="w-full h-full object-contain rounded-2xl"
            onError={() => setImgError(true)}
          />
        ) : (
          <Activity size={32} />
        )}
      </div>
    );
  }

  return (
    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${effectiveUrl ? '' : 'bg-primary text-primary-foreground font-bold text-sm'} ${className}`} data-testid="wizfood-logo-sm">
      {effectiveUrl ? (
        <img
          src={effectiveUrl}
          alt="Logo"
          className="w-full h-full object-contain rounded-lg"
          onError={() => setImgError(true)}
        />
      ) : (
        'W'
      )}
    </div>
  );
}
