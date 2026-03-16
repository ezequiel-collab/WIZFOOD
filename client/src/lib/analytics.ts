let sentryReact: any = null;
let gaReady = false;

declare global {
  interface Window {
    dataLayer: any[];
    gtag: (...args: any[]) => void;
  }
}

export async function initAnalytics() {
  const sentryDsn = (import.meta as any).env?.VITE_SENTRY_DSN || '';
  if (sentryDsn) {
    try {
      sentryReact = await import('@sentry/react');
      sentryReact.init({
        dsn: sentryDsn,
        environment: (import.meta as any).env?.MODE || 'development',
        tracesSampleRate: 0.2,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
      });
    } catch {}
  }

  const gaMeasurementId = (import.meta as any).env?.VITE_GA_MEASUREMENT_ID || '';
  if (!gaMeasurementId) return;

  try {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', gaMeasurementId, {
      send_page_view: true,
      cookie_flags: 'SameSite=None;Secure',
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`;
    document.head.appendChild(script);
    gaReady = true;
  } catch {}
}

export function identifyUser(userId: string, props?: Record<string, any>) {
  if (gaReady && window.gtag) {
    window.gtag('set', 'user_properties', {
      user_id: userId,
      role: props?.role || '',
      country: props?.country || '',
    });
    window.gtag('config', (import.meta as any).env?.VITE_GA_MEASUREMENT_ID, {
      user_id: userId,
    });
  }
  if (sentryReact) {
    sentryReact.setUser({ id: userId, ...props });
  }
}

export function resetAnalytics() {
  if (gaReady && window.gtag) {
    window.gtag('set', 'user_properties', {
      user_id: undefined,
      role: undefined,
      country: undefined,
    });
  }
  if (sentryReact) {
    sentryReact.setUser(null);
  }
}

export function trackEvent(event: string, properties?: Record<string, any>) {
  if (!gaReady || !window.gtag) return;
  const safe: Record<string, any> = {};
  if (properties) {
    for (const [k, v] of Object.entries(properties)) {
      if (typeof v === 'string' && v.length > 100) continue;
      if (['password', 'token', 'email', 'name', 'phone'].includes(k)) continue;
      safe[k] = v;
    }
  }
  window.gtag('event', event, safe);
}

export function trackPageView(path: string) {
  if (!gaReady || !window.gtag) return;
  window.gtag('event', 'page_view', { page_path: path });
}

export function captureError(error: Error, context?: Record<string, any>) {
  if (sentryReact) {
    sentryReact.captureException(error, { extra: context });
  }
}

export function getSentryReact() {
  return sentryReact;
}
