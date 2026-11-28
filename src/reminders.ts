import * as Notifications from 'expo-notifications';
import { notificationAgent } from './notificationAgent';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Returns an error message if the reminder could not be scheduled (BR-03), otherwise null. */
export async function remindAt(title: string, when: Date, refId: string, refType = 'task'): Promise<string | null> {
  return notificationAgent.schedule(title, when, refId, refType);
}
