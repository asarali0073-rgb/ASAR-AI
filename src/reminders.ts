import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { q, x, uid } from './db';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Returns an error message if the reminder could not be scheduled (BR-03), otherwise null. */
export async function remindAt(title: string, when: Date, refId: string, refType = 'task'): Promise<string | null> {
  if (Platform.OS === 'web') return 'Reminders are available in the mobile app only.';
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('default', { name: 'Reminders', importance: Notifications.AndroidImportance.HIGH });
  const p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return 'Notifications are turned off. Enable them in system settings to get reminders.';
  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: { title: 'ASAR-AI', body: title },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
    });
    x('INSERT INTO reminders(id,ref_type,ref_id,fire_at,notification_id,title) VALUES(?,?,?,?,?,?)', uid(), refType, refId, when.toISOString(), notificationId, title);
    return null;
  } catch (e: any) { return `Could not schedule the reminder: ${e.message}`; }
}

export type Reminder = { id: string; ref_id: string; fire_at: string; title: string; notification_id: string | null };
export const upcomingReminders = () =>
  q<Reminder>('SELECT * FROM reminders WHERE fire_at>? AND notification_id IS NOT NULL ORDER BY fire_at', new Date().toISOString());

/** Cancels every reminder attached to a task (or to a standalone reminder id). */
export async function cancelReminders(refId: string): Promise<void> {
  for (const r of q<Reminder>('SELECT * FROM reminders WHERE ref_id=?', refId)) {
    if (r.notification_id) await Notifications.cancelScheduledNotificationAsync(r.notification_id);
    x('DELETE FROM reminders WHERE id=?', r.id);
  }
}
