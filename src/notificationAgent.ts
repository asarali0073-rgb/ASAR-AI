import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from './secureStore';
import { q, x } from './db';
import { NotificationAgentCore, type NotificationDriver, type NotificationStore, type ReminderRecord } from './notificationAgentCore';
import type { NotificationData } from './notificationAgentCore';

type ReminderRow = { id: string; ref_type: string; ref_id: string; fire_at: string };

const driver: NotificationDriver = {
  async createAndroidChannel() {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Reminders', importance: Notifications.AndroidImportance.HIGH,
    });
  },
  async getPermission() { return (await Notifications.getPermissionsAsync()).granted; },
  async requestPermission() { return (await Notifications.requestPermissionsAsync()).granted; },
  schedule(title, when, data) {
    return Notifications.scheduleNotificationAsync({
      content: { title: 'ASAR-AI', body: title, data },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
    });
  },
  cancel: id => Notifications.cancelScheduledNotificationAsync(id),
  cancelAll: () => Notifications.cancelAllScheduledNotificationsAsync(),
  async listScheduledIds() {
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    return pending.map(item => item.identifier);
  },
};

const store: NotificationStore = {
  async getEnabled() { return (await SecureStore.getItemAsync('profile_notifications')) !== 'off'; },
  setEnabled(enabled) { return SecureStore.setItemAsync('profile_notifications', enabled ? 'on' : 'off'); },
  list() {
    return q<ReminderRow>('SELECT * FROM reminders').map(r => ({ id:r.id, refType:r.ref_type, refId:r.ref_id, fireAt:r.fire_at }));
  },
  add(r: ReminderRecord) { x('INSERT INTO reminders(id,ref_type,ref_id,fire_at) VALUES(?,?,?,?)', r.id,r.refType,r.refId,r.fireAt); },
  remove(id) { x('DELETE FROM reminders WHERE id=?', id); },
  clear() { x('DELETE FROM reminders'); },
};

export const notificationAgent = new NotificationAgentCore(Platform.OS, driver, store);
export const addNotificationTapListener = (listener: (data: NotificationData) => void) =>
  Notifications.addNotificationResponseReceivedListener(response => {
    listener({
      ...(response.notification.request.content.data as NotificationData),
      responseIdentifier: response.notification.request.identifier,
    });
  });
export const getInitialNotificationTap = async (): Promise<NotificationData | null> => {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (!response) return null;
  await Notifications.clearLastNotificationResponseAsync();
  return {
    ...(response.notification.request.content.data as NotificationData),
    responseIdentifier: response.notification.request.identifier,
  };
};
