import * as SecureStore from './secureStore';

/** Browser companion: local device notifications are not supported on this app's web build. */
export const notificationAgent = {
  async schedule(): Promise<string | null> {
    return 'Reminders are available in the mobile app only.';
  },
  async cancelFor(): Promise<void> {},
  async reconcile(): Promise<void> {},
  async setEnabled(enabled: boolean): Promise<void> {
    await SecureStore.setItemAsync('profile_notifications', enabled ? 'on' : 'off');
  },
};

export const addNotificationTapListener = (_listener: (data: { reminderId?: unknown; reminderType?: unknown; responseIdentifier?: string }) => void) => ({ remove() {} });
export const getInitialNotificationTap = async () => null;
