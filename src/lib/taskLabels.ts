import type { TaskStatus } from '../types/task'

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  blocked: 'Blocked',
  completed: 'Completed',
  archived: 'Archived',
}

export const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'blocked', 'completed', 'archived']
