export type TaskCompletion = { done?: number | boolean | null };

export function taskTotals(tasks: TaskCompletion[]) {
  return { total: tasks.length, done: tasks.filter(task => Boolean(task.done)).length };
}
