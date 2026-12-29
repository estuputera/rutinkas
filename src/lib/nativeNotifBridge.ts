/**
 * Kontrak TypeScript antara frontend web SakuHarian dan plugin native Android
 * (Capacitor + NotificationListenerService) tanpa mengimpor paket @capacitor/*
 * yang belum terpasang di build web.
 */

export interface CapturedBankNotification {
  id: string;
  packageName: string;
  appLabel: string;
  title: string;
  text: string;
  postedAt: string; // ISO string
}

export interface NotifPermissionStatus {
  granted: boolean;
  restrictedSettingsLikely?: boolean;
  batteryUnrestricted?: boolean;
}

export interface NotifListenerBridge {
  checkPermission: () => Promise<NotifPermissionStatus>;
  openPermissionSettings: () => Promise<void>;
  openAppDetailsSettings?: () => Promise<void>;
  openBatteryOptimizationSettings?: () => Promise<void>;
  startListening: (
    onNotification: (payload: CapturedBankNotification) => void,
  ) => Promise<() => void>;
}

interface CapacitorListenerHandle {
  remove: () => Promise<void>;
}

interface RawCapacitorNotifPlugin {
  checkPermission?: () => Promise<NotifPermissionStatus>;
  openPermissionSettings?: () => Promise<void>;
  openAppDetailsSettings?: () => Promise<void>;
  openBatteryOptimizationSettings?: () => Promise<void>;
  getPendingNotifications?: () => Promise<{ notifications?: CapturedBankNotification[] }>;
  addListener?: (
    eventName: string,
    listenerFunc: (payload: CapturedBankNotification) => void,
  ) => Promise<CapacitorListenerHandle> | CapacitorListenerHandle;
  startListening?: (
    onNotification: (payload: CapturedBankNotification) => void,
  ) => Promise<() => void>;
}

interface CapacitorWindowLike {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      NotifListener?: RawCapacitorNotifPlugin;
    };
  };
}

export function isNativePlatform(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const cap = (window as unknown as CapacitorWindowLike).Capacitor;
    return Boolean(cap?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function getNativePlatformName(): 'android' | 'ios' | 'web' {
  if (typeof window === 'undefined') return 'web';
  try {
    const cap = (window as unknown as CapacitorWindowLike).Capacitor;
    if (!cap?.isNativePlatform?.()) return 'web';
    const platform = cap.getPlatform?.();
    if (platform === 'android' || platform === 'ios') return platform;
    return 'android';
  } catch {
    return 'web';
  }
}

export function getNativeNotifBridge(): NotifListenerBridge | null {
  if (!isNativePlatform()) return null;
  try {
    const cap = (window as unknown as CapacitorWindowLike).Capacitor;
    const raw = cap?.Plugins?.NotifListener;
    if (
      !raw ||
      typeof raw.checkPermission !== 'function' ||
      typeof raw.openPermissionSettings !== 'function'
    ) {
      return null;
    }

    // Jika plugin sudah menyediakan startListening langsung
    if (typeof raw.startListening === 'function') {
      return raw as NotifListenerBridge;
    }

    // Bungkus plugin Capacitor standar (addListener + getPendingNotifications)
    if (typeof raw.addListener !== 'function') {
      return null;
    }

    const checkPermission = raw.checkPermission.bind(raw);
    const openPermissionSettings = raw.openPermissionSettings.bind(raw);
    const openAppDetailsSettings =
      typeof raw.openAppDetailsSettings === 'function'
        ? raw.openAppDetailsSettings.bind(raw)
        : undefined;
    const openBatteryOptimizationSettings =
      typeof raw.openBatteryOptimizationSettings === 'function'
        ? raw.openBatteryOptimizationSettings.bind(raw)
        : undefined;
    const getPending =
      typeof raw.getPendingNotifications === 'function'
        ? raw.getPendingNotifications.bind(raw)
        : undefined;
    const addListener = raw.addListener.bind(raw);

    return {
      checkPermission,
      openPermissionSettings,
      openAppDetailsSettings,
      openBatteryOptimizationSettings,
      startListening: async (onNotification) => {
        const drainPending = async () => {
          if (!getPending) return;
          try {
            const res = await getPending();
            const list = Array.isArray(res?.notifications) ? res.notifications : [];
            for (const item of list) {
              if (item && typeof item.text === 'string') {
                onNotification(item);
              }
            }
          } catch {
            // abaikan jika gagal membaca antrean native
          }
        };

        const handle = await Promise.resolve(
          addListener('bankNotification', (payload) => {
            if (payload && typeof payload.text === 'string') {
              onNotification(payload);
            }
          }),
        );

        await drainPending();

        const onVisibility = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            void drainPending();
          }
        };
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', onVisibility);
        }

        return () => {
          if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', onVisibility);
          }
          void handle?.remove?.();
        };
      },
    };
  } catch {
    return null;
  }
}
