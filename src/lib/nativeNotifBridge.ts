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

interface CapacitorWindowLike {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      NotifListener?: NotifListenerBridge;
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
    const plugin = cap?.Plugins?.NotifListener;
    if (
      plugin &&
      typeof plugin.checkPermission === 'function' &&
      typeof plugin.openPermissionSettings === 'function' &&
      typeof plugin.startListening === 'function'
    ) {
      return plugin;
    }
    return null;
  } catch {
    return null;
  }
}
