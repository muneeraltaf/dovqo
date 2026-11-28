import type { Priority, Task, TaskView } from '../types/task'
import { isDueToday, isDueWithinDays, isPastDate } from './dates'

const priorityWeight: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
}

export function isActive(task: Task): boolean {
  return !task.deletedAt && task.status !== 'archived'
}

export function isPending(task: Task): boolean {
  return isActive(task) && task.status !== 'completed'
}

export function isOverdue(task: Task): boolean {
  return isPending(task) && isPastDate(task.endAt)
}

export function isDueTodayTask(task: Task): boolean {
  return isPending(task) && isDueToday(task.endAt)
}

export function isUpcoming(task: Task, days = 7): boolean {
  return isPending(task) && isDueWithinDays(task.endAt, days)
}

export function isCompleted(task: Task): boolean {
  return isActive(task) && task.status === 'completed'
}

export function isArchived(task: Task): boolean {
  return !task.deletedAt && task.status === 'archived'
}

export function matchesTaskView(task: Task, view: TaskView): boolean {
  switch (view) {
    case 'all':
      return isActive(task)
    case 'pending':
      return isPending(task)
    case 'overdue':
      return isOverdue(task)
    case 'completed':
      return isCompleted(task)
    case 'archived':
      return isArchived(task)
  }
}

export function getUpcomingTasks(tasks: Task[], days = 7): Task[] {
  return sortTasks(tasks.filter((task) => isUpcoming(task, days)))
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const overdueDiff = Number(isOverdue(b)) - Number(isOverdue(a))
    if (overdueDiff !== 0) return overdueDiff

    const priorityDiff = priorityWeight[a.priority] - priorityWeight[b.priority]
    if (priorityDiff !== 0) return priorityDiff

    const aDate = a.endAt ? new Date(a.endAt).getTime() : Number.MAX_SAFE_INTEGER
    const bDate = b.endAt ? new Date(b.endAt).getTime() : Number.MAX_SAFE_INTEGER
    if (aDate !== bDate) return aDate - bDate

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })
}

export interface TaskStats {
  total: number
  pending: number
  overdue: number
  completed: number
  archived: number
  dueToday: number
  upcoming: number
  completionRate: number
  averageProgress: number
}

export function getTaskStats(tasks: Task[]): TaskStats {
  const active = tasks.filter(isActive)
  const completed = active.filter(isCompleted).length
  const totalProgress = active.reduce((sum, task) => sum + task.progress, 0)

  return {
    total: active.length,
    pending: active.filter(isPending).length,
    overdue: active.filter(isOverdue).length,
    completed,
    archived: tasks.filter(isArchived).length,
    dueToday: active.filter(isDueTodayTask).length,
    upcoming: active.filter((task) => isUpcoming(task)).length,
    completionRate: active.length === 0 ? 0 : Math.round((completed / active.length) * 100),
    averageProgress: active.length === 0 ? 0 : Math.round(totalProgress / active.length),
  }
}
