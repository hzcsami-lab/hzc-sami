import { useEffect, useState } from 'react';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerNexoraServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch {
    return null;
  }
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  return online;
}

export async function subscribeBrowserPush(vapidPublicKey?: string | null): Promise<{
  ok: boolean;
  reason?: string;
  subscription?: { endpoint: string; keys: { p256dh: string; auth: string } };
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, reason: 'Browser notifications are not supported on this device.' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, reason: 'Notification permission was denied by the browser.' };
  }
  const reg = await registerNexoraServiceWorker();
  if (!reg) {
    return { ok: false, reason: 'Service Worker registration unavailable.' };
  }
  if (!('pushManager' in reg)) {
    return { ok: false, reason: 'PushManager is unavailable in this browser.' };
  }
  if (!vapidPublicKey) {
    return {
      ok: false,
      reason: 'Server VAPID_PUBLIC_KEY is not configured yet. Foreground notifications remain active.',
    };
  }
  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as unknown as BufferSource,
      });
    }
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return { ok: false, reason: 'Push subscription did not return encryption keys.' };
    }
    return {
      ok: true,
      subscription: {
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      },
    };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Unable to register browser push subscription.',
    };
  }
}

export async function triggerLocalServiceWorkerNotification(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (reg && 'showNotification' in reg) {
    await reg.showNotification(title, {
      body,
      icon: '/icon.svg',
      badge: '/icon.svg',
    }).catch(() => {});
  } else {
    try {
      new Notification(title, { body, icon: '/icon.svg' });
    } catch {
      // ignore on platforms requiring SW showNotification
    }
  }
}
