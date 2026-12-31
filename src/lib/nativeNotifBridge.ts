/**
 * Kontrak TypeScript antara frontend web SakuHarian dan plugin native Android
 * (Capacitor + NotificationListenerService + Local Notifications)
 * tanpa mengimpor paket @capacitor/* yang belum terpasang di build web.
 */

export interface CapturedBankNotification {
  id: string;
  packageName: string;
  appLabel: string;
  title: string;
  text: string;
  postTime?: number;
  postedAt: string; // ISO string
}

export interface NativeNotificationAction {
  action: 'save' | 'ignore' | 'undo';
  logId?: string;
  transactionId?: string;
  timestamp?: number;
}

export interface LocalNotificationPayload {
  title: string;
  body: string;
  mode?: 'auto_saved' | 'ask_confirm' | 'alert';
  logId?: string;
  transactionId?: string;
}

export interface NotifPermissionStatus {
  granted: boolean;
  postNotifGranted?: boolean;
  restrictedSettingsLikely?: boolean;
  batteryUnrestricted?: boolean;
}

export interface NotifListenerBridge {
  checkPermission: () => Promise<NotifPermissionStatus>;
  requestPostNotifications?: () => Promise<{ granted: boolean }>;
  openPermissionSettings: () => Promise<void>;
  openAppDetailsSettings?: () => Promise<void>;
  openBatteryOptimizationSettings?: () => Promise<void>;
  showLocalNotification?: (payload: LocalNotificationPayload) => Promise<{ shown: boolean }>;
  scheduleDailyStreakReminder?: (opts: {
    enabled: boolean;
    hour?: number;
    minute?: number;
    title?: string;
    body?: string;
  }) => Promise<{ scheduled: boolean }>;
  startListening: (
    onNotification: (payload: CapturedBankNotification) => void,
  ) => Promise<() => void>;
  startActionListening?: (
    onAction: (payload: NativeNotificationAction) => void,
  ) => Promise<() => void>;
}

interface CapacitorListenerHandle {
  remove: () => Promise<void>;
}

interface RawCapacitorNotifPlugin {
  checkPermission?: () => Promise<NotifPermissionStatus>;
  requestPostNotifications?: () => Promise<{ granted: boolean }>;
  openPermissionSettings?: () => Promise<void>;
  openAppDetailsSettings?: () => Promise<void>;
  openBatteryOptimizationSettings?: () => Promise<void>;
  showLocalNotification?: (payload: LocalNotificationPayload) => Promise<{ shown: boolean }>;
  scheduleDailyStreakReminder?: (opts: {
    enabled: boolean;
    hour?: number;
    minute?: number;
    title?: string;
    body?: string;
  }) => Promise<{ scheduled: boolean }>;
  getPendingNotifications?: () => Promise<{ notifications?: CapturedBankNotification[] }>;
  getPendingActions?: () => Promise<{ actions?: NativeNotificationAction[] }>;
  addListener?: (
    eventName: string,
    listenerFunc: (payload: unknown) => void,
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

    const checkPermission = raw.checkPermission.bind(raw);
    const requestPostNotifications =
      typeof raw.requestPostNotifications === 'function'
        ? raw.requestPostNotifications.bind(raw)
        : undefined;
    const openPermissionSettings = raw.openPermissionSettings.bind(raw);
    const openAppDetailsSettings =
      typeof raw.openAppDetailsSettings === 'function'
        ? raw.openAppDetailsSettings.bind(raw)
        : undefined;
    const openBatteryOptimizationSettings =
      typeof raw.openBatteryOptimizationSettings === 'function'
        ? raw.openBatteryOptimizationSettings.bind(raw)
        : undefined;
    const showLocalNotification =
      typeof raw.showLocalNotification === 'function'
        ? raw.showLocalNotification.bind(raw)
        : undefined;
    const scheduleDailyStreakReminder =
      typeof raw.scheduleDailyStreakReminder === 'function'
        ? raw.scheduleDailyStreakReminder.bind(raw)
        : undefined;
    const getPending =
      typeof raw.getPendingNotifications === 'function'
        ? raw.getPendingNotifications.bind(raw)
        : undefined;
    const getPendingActions =
      typeof raw.getPendingActions === 'function'
        ? raw.getPendingActions.bind(raw)
        : undefined;
    const addListener =
      typeof raw.addListener === 'function' ? raw.addListener.bind(raw) : undefined;

    if (typeof raw.startListening === 'function') {
      return {
        checkPermission,
        requestPostNotifications,
        openPermissionSettings,
        openAppDetailsSettings,
        openBatteryOptimizationSettings,
        showLocalNotification,
        scheduleDailyStreakReminder,
        startListening: raw.startListening.bind(raw),
      };
    }

    if (!addListener) {
      return null;
    }

    return {
      checkPermission,
      requestPostNotifications,
      openPermissionSettings,
      openAppDetailsSettings,
      openBatteryOptimizationSettings,
      showLocalNotification,
      scheduleDailyStreakReminder,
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
            const item = payload as CapturedBankNotification | null;
            if (item && typeof item.text === 'string') {
              onNotification(item);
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
      startActionListening: async (onAction) => {
        const drainActions = async () => {
          if (!getPendingActions) return;
          try {
            const res = await getPendingActions();
            const list = Array.isArray(res?.actions) ? res.actions : [];
            for (const item of list) {
              if (item && typeof item.action === 'string') {
                onAction(item);
              }
            }
          } catch {
            // abaikan jika gagal membaca aksi native
          }
        };

        const handle = await Promise.resolve(
          addListener('notificationAction', (payload) => {
            const item = payload as NativeNotificationAction | null;
            if (item && typeof item.action === 'string') {
              onAction(item);
            }
          }),
        );

        await drainActions();

        const onVisibility = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            void drainActions();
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

export async function emitNativeLocalNotification(
  payload: LocalNotificationPayload,
): Promise<boolean> {
  const bridge = getNativeNotifBridge();
  if (!bridge?.showLocalNotification) return false;
  try {
    const res = await bridge.showLocalNotification(payload);
    return Boolean(res?.shown);
  } catch {
    return false;
  }
}
