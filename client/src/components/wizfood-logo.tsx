import { Activity } from 'lucide-react';
import { useBranding } from '@/hooks/use-branding';

interface WizfoodLogoProps {
  size?: 'sm' | 'lg';
  className?: string;
}

export function WizfoodLogo({ size = 'sm', className = '' }: WizfoodLogoProps) {
  const { logoUrl } = useBranding();

  if (size === 'lg') {
    return (
      <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${logoUrl ? '' : 'bg-primary/20 text-primary'} ${className}`} data-testid="wizfood-logo-lg">
        {logoUrl ? (
          <img src={logoUrl} alt="Wizfood" className="w-full h-full object-contain rounded-2xl" />
        ) : (
          <Activity size={32} />
        )}
      </div>
    );
  }

  return (
    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${logoUrl ? '' : 'bg-primary text-primary-foreground font-bold text-sm'} ${className}`} data-testid="wizfood-logo-sm">
      {logoUrl ? (
        <img src={logoUrl} alt="Wizfood" className="w-full h-full object-contain rounded-lg" />
      ) : (
        'W'
      )}
    </div>
  );
}
