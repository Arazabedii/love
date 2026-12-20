/**
 * Live PWA Notification helper using Service Worker `showNotification`
 * with graceful fallback to standard `Notification` API.
 * Strictly client-safe & opt-in; never fires when the app tab is visible.
 */

const ALERTS_KEY = 'halo_live_alerts_enabled';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function isLiveAlertsEnabled(): boolean {
  try {
    return localStorage.getItem(ALERTS_KEY) === '1' && getNotificationPermission() === 'granted';
  } catch {
    return false;
  }
}

export function setLiveAlertsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(ALERTS_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export async function requestLiveAlertsPermission(): Promise<boolean> {
  if (!isNotificationSupported()) return false;
  try {
    const res = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    const ok = res === 'granted';
    setLiveAlertsEnabled(ok);
    return ok;
  } catch {
    return false;
  }
}

export async function dispatchHaloNotification(
  title: string,
  body: string,
  tag = 'halo-live'
): Promise<void> {
  if (!isLiveAlertsEnabled()) return;
  if (typeof document !== 'undefined' && !document.hidden) return;
  const opts: NotificationOptions = {
    body,
    icon: './icons/halo-v5-192.png',
    badge: './icons/halo-v5-192.png',
    tag
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, opts);
        return;
      }
    }
  } catch {
    // fall through
  }
  try {
    new Notification(title, opts);
  } catch {
    // ignore
  }
}
