export type ReminderRecord = { id: string; refType: string; refId: string; fireAt: string };
export type NotificationData = { reminderId?: unknown; reminderType?: unknown; responseIdentifier?: string };
export const routeForNotification = (data: NotificationData): '/(tabs)/tasks' | '/(tabs)/chat' =>
  data.reminderType === 'task' ? '/(tabs)/tasks' : '/(tabs)/chat';

export type NotificationDriver = {
  createAndroidChannel(): Promise<void>;
  getPermission(): Promise<boolean>;
  requestPermission(): Promise<boolean>;
  schedule(title: string, when: Date, data: { reminderId: string; reminderType: string }): Promise<string>;
  cancel(id: string): Promise<void>;
  cancelAll(): Promise<void>;
  listScheduledIds(): Promise<string[]>;
};

export type NotificationStore = {
  getEnabled(): Promise<boolean>;
  setEnabled(enabled: boolean): Promise<void>;
  list(): ReminderRecord[];
  add(record: ReminderRecord): void;
  remove(id: string): void;
  clear(): void;
};

export class NotificationAgentCore {
  private platform: string;
  private driver: NotificationDriver;
  private store: NotificationStore;
  private clock: () => number;

  constructor(
    platform: string,
    driver: NotificationDriver,
    store: NotificationStore,
    clock: () => number = Date.now,
  ) {
    this.platform = platform;
    this.driver = driver;
    this.store = store;
    this.clock = clock;
  }

  async schedule(title: string, when: Date, refId: string, refType = 'task'): Promise<string | null> {
    if (this.platform === 'web') return 'Reminders are available in the mobile app only.';
    if (!title.trim() || !refId) return 'A reminder needs a title and reference.';
    if (!Number.isFinite(when.getTime()) || when.getTime() <= this.clock()) return 'Choose a future time for the reminder.';
    if (!(await this.store.getEnabled())) return 'Notifications are turned off in Profile settings.';

    const fireAt = when.toISOString();
    if (this.store.list().some(r => r.refId === refId && r.fireAt === fireAt)) return null;
    try {
      if (this.platform === 'android') await this.driver.createAndroidChannel();
      let granted = await this.driver.getPermission();
      if (!granted) granted = await this.driver.requestPermission();
      if (!granted) return 'Notifications are not permitted. Enable them in system settings to receive reminders.';

      const notificationId = await this.driver.schedule(title.trim(), when, { reminderId: refId, reminderType: refType });
      try {
        this.store.add({ id: notificationId, refType, refId, fireAt });
      } catch (error) {
        await this.driver.cancel(notificationId);
        throw error;
      }
      return null;
    } catch (error: any) {
      return `Could not schedule the reminder: ${error?.message ?? 'unknown error'}`;
    }
  }

  async cancelFor(refId: string): Promise<void> {
    for (const reminder of this.store.list().filter(r => r.refId === refId)) {
      await this.driver.cancel(reminder.id);
      this.store.remove(reminder.id);
    }
  }

  async reconcile(): Promise<void> {
    if (this.platform === 'web') return;
    const scheduledIds = new Set(await this.driver.listScheduledIds());
    for (const reminder of this.store.list()) {
      if (!scheduledIds.has(reminder.id)) this.store.remove(reminder.id);
    }
  }

  async setEnabled(enabled: boolean): Promise<void> {
    if (!enabled && this.platform !== 'web') {
      await this.driver.cancelAll();
      this.store.clear();
    }
    await this.store.setEnabled(enabled);
  }
}
