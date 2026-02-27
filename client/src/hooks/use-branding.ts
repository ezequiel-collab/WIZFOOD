import { useState, useEffect } from 'react';

let cachedLogoUrl: string | null = null;
let cachedAt = 0;
let fetchPromise: Promise<void> | null = null;
const CACHE_TTL = 5 * 60 * 1000;

function isCacheValid(): boolean {
  return cachedLogoUrl !== null && (Date.now() - cachedAt) < CACHE_TTL;
}

export function useBranding() {
  const [logoUrl, setLogoUrl] = useState<string | null>(cachedLogoUrl);

  useEffect(() => {
    if (isCacheValid()) {
      setLogoUrl(cachedLogoUrl);
      return;
    }
    cachedLogoUrl = null;
    fetchPromise = null;
    if (!fetchPromise) {
      fetchPromise = fetch('/api/branding')
        .then(r => r.json())
        .then(data => {
          cachedLogoUrl = data.logoUrl || '';
          cachedAt = Date.now();
        })
        .catch(() => {
          cachedLogoUrl = '';
          cachedAt = Date.now();
        });
    }
    fetchPromise.then(() => setLogoUrl(cachedLogoUrl));
  }, []);

  return { logoUrl: logoUrl || null };
}

export function invalidateBrandingCache() {
  cachedLogoUrl = null;
  cachedAt = 0;
  fetchPromise = null;
}
