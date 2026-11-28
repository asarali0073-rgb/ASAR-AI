import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { migrate } from '../src/db';
import '../src/reminders';
import { C } from '../src/theme';
import { useEffect, useRef } from 'react';
import { notificationAgent } from '../src/notificationAgent';
import { addNotificationTapListener, getInitialNotificationTap } from '../src/notificationAgent';
import { routeForNotification } from '../src/notificationAgentCore';
import { useRouter } from 'expo-router';

export { ErrorBoundary } from 'expo-router';

migrate();

export default function Root() {
  const router = useRouter();
  const openedResponse = useRef<string | null>(null);
  useEffect(() => {
    const openReminder = (data: { reminderId?: unknown; reminderType?: unknown; responseIdentifier?: string }) => {
      if (data.responseIdentifier && openedResponse.current === data.responseIdentifier) return;
      openedResponse.current = data.responseIdentifier ?? null;
      router.push(routeForNotification(data));
    };
    const subscription = addNotificationTapListener(openReminder);
    notificationAgent.reconcile().catch(() => {});
    getInitialNotificationTap().then(data => { if (data) openReminder(data); }).catch(() => {});
    return () => subscription.remove();
  }, [router]);
  return (<>
    <StatusBar style="light" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
  </>);
}
