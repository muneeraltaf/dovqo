import type { Priority, Task, TaskStatus } from '../types/task'
import { isDueToday, isDueWithinDays, isPastDate } from './dates'

export interface TeamFilterState {
  memberId: string
  priority: string
  status: string
  deadline: string
  creatorId: string
}

export const emptyTeamFilters: TeamFilterState = {
  memberId: '',
  priority: '',
  status: '',
  deadline: '',
  creatorId: '',
}

export function applyTeamFilters(tasks: Task[], filters: TeamFilterState): Task[] {
  return tasks.filter((task) => {
    if (filters.memberId && !task.assigneeIds.includes(filters.memberId)) return false
    if (filters.priority && task.priority !== (filters.priority as Priority)) return false
    if (filters.status && task.status !== (filters.status as TaskStatus)) return false
    if (filters.creatorId && task.createdBy !== filters.creatorId) return false

    if (filters.deadline === 'overdue' && !(task.status !== 'completed' && isPastDate(task.endAt))) return false
    if (filters.deadline === 'today' && !isDueToday(task.endAt)) return false
    if (filters.deadline === 'week' && !isDueWithinDays(task.endAt, 7)) return false
    if (filters.deadline === 'none' && task.endAt) return false
    return true
  })
}

export interface TeamStats {
  total: number
  pending: number
  inProgress: number
  overdue: number
  completed: number
  archived: number
  progress: number
}

export function getTeamStats(tasks: Task[]): TeamStats {
  const active = tasks.filter((task) => !task.deletedAt && task.status !== 'archived')
  const pending = active.filter((task) => task.status !== 'completed')
  return {
    total: active.length,
    pending: pending.length,
    inProgress: active.filter(
      (task) => task.status === 'in_progress' || (task.status !== 'completed' && task.progress > 0),
    ).length,
    overdue: pending.filter((task) => isPastDate(task.endAt)).length,
    completed: active.filter((task) => task.status === 'completed').length,
    archived: tasks.filter((task) => task.status === 'archived' && !task.deletedAt).length,
    progress: active.length === 0 ? 0 : Math.round(active.reduce((sum, task) => sum + task.progress, 0) / active.length),
  }
}

export function getMemberWorkload(tasks: Task[], memberIds: string[]): Record<string, number> {
  const active = tasks.filter((task) => !task.deletedAt && task.status !== 'archived' && task.status !== 'completed')
  return Object.fromEntries(
    memberIds.map((id) => [id, active.filter((task) => task.assigneeIds.includes(id)).length]),
  )
}

export interface RecentActivity {
  taskId: string
  taskTitle: string
  type: string
  message: string
  actorName: string
  createdAt: string
}

export function getRecentActivity(tasks: Task[], limit = 8): RecentActivity[] {
  return tasks
    .filter((task) => !task.deletedAt)
    .flatMap((task) =>
      task.updates.map((update) => ({
        taskId: task.id,
        taskTitle: task.title,
        type: update.type,
        message: update.message,
        actorName: update.actorName,
        createdAt: update.createdAt,
      })),
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit)
}
