export async function remindAt(_title: string, _when: Date, _refId: string, _refType = 'task'): Promise<string | null> {
  return 'Reminders are available in the mobile app only.';
}

export type Reminder = { id: string; ref_id: string; fire_at: string; title: string; notification_id: string | null };
export const upcomingReminders = (): Reminder[] => [];
export async function cancelReminders(_refId: string): Promise<void> {}
