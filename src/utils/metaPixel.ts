declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: (...args: unknown[]) => void;
  }
}

let initializedPixelId = '';

export function initMetaPixel(pixelId?: string, enabled?: boolean): void {
  if (typeof window === 'undefined' || !enabled) return;
  const cleanId = (pixelId || '').replace(/[^0-9]/g, '');
  if (!cleanId || initializedPixelId === cleanId) return;

  if (!window.fbq) {
    const queueFn = function (...args: unknown[]) {
      const q = (queueFn as unknown as { queue?: unknown[][] }).queue || [];
      const callMethod = (queueFn as unknown as { callMethod?: (...a: unknown[]) => void }).callMethod;
      if (callMethod) {
        callMethod(...args);
      } else {
        q.push(args);
      }
      (queueFn as unknown as { queue?: unknown[][] }).queue = q;
    } as unknown as NonNullable<Window['fbq']> & {
      push?: (...args: unknown[]) => void;
      loaded?: boolean;
      version?: string;
      queue?: unknown[][];
    };

    queueFn.push = queueFn;
    queueFn.loaded = true;
    queueFn.version = '2.0';
    queueFn.queue = [];
    window.fbq = queueFn;
    if (!window._fbq) window._fbq = queueFn;

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript?.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      document.head.appendChild(script);
    }
  }

  window.fbq('init', cleanId);
  window.fbq('track', 'PageView');
  initializedPixelId = cleanId;
}

export function trackMetaEvent(
  eventName: 'CompleteRegistration' | 'InitiateCheckout' | 'Purchase' | 'Lead',
  params?: Record<string, unknown>
): void {
  if (typeof window === 'undefined' || !initializedPixelId || !window.fbq) return;
  try {
    if (params) {
      window.fbq('track', eventName, params);
    } else {
      window.fbq('track', eventName);
    }
  } catch {
    // tracking must never block user interactions
  }
}
