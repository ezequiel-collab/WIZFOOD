let posthogInstance: any = null;
let sentryReact: any = null;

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
      console.log('[analytics] Sentry initialized');
    } catch (e) {
      console.warn('[analytics] Sentry init failed');
    }
  }

  const posthogKey = (import.meta as any).env?.VITE_POSTHOG_KEY || '';
  const posthogHost = (import.meta as any).env?.VITE_POSTHOG_HOST || '';
  if (posthogKey) {
    try {
      const posthogModule = await import('posthog-js');
      posthogInstance = posthogModule.default;
      posthogInstance.init(posthogKey, {
        api_host: posthogHost || 'https://us.i.posthog.com',
        autocapture: false,
        capture_pageview: true,
        capture_pageleave: true,
        persistence: 'localStorage',
        loaded: () => console.log('[analytics] PostHog initialized'),
      });
    } catch (e) {
      console.warn('[analytics] PostHog init failed');
    }
  }
}

export function identifyUser(userId: string, props?: Record<string, any>) {
  posthogInstance?.identify(userId, props);
  if (sentryReact) {
    sentryReact.setUser({ id: userId, ...props });
  }
}

export function resetAnalytics() {
  posthogInstance?.reset();
  if (sentryReact) {
    sentryReact.setUser(null);
  }
}

export function trackEvent(event: string, properties?: Record<string, any>) {
  posthogInstance?.capture(event, properties);
}

export function captureError(error: Error, context?: Record<string, any>) {
  if (sentryReact) {
    sentryReact.captureException(error, { extra: context });
  }
}

export function getSentryReact() {
  return sentryReact;
}
