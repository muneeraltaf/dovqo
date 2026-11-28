import { format } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { createTask } from './taskFactory'
import {
  getTaskStats,
  isDueTodayTask,
  isOverdue,
  isPending,
  isUpcoming,
  matchesTaskView,
  sortTasks,
} from './taskFilters'
import type { Task } from '../types/task'

function taskWithDeadline(offsetDays: number, hour = 12): Task {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  date.setHours(hour, 0, 0, 0)
  return createTask({ title: `Task ${offsetDays}`, endAt: date.toISOString() })
}

describe('task categories and deadlines', () => {
  it('classifies overdue tasks from deadlines without mutating status', () => {
    const overdue = taskWithDeadline(-1)
    const future = taskWithDeadline(2)

    expect(isOverdue(overdue)).toBe(true)
    expect(matchesTaskView(overdue, 'overdue')).toBe(true)
    expect(matchesTaskView(overdue, 'pending')).toBe(true)
    expect(matchesTaskView(future, 'overdue')).toBe(false)
    expect(overdue.status).toBe('todo')
  })

  it('detects tasks due today and upcoming within seven days', () => {
    const today = createTask({
      title: 'Due today',
      endAt: `${format(new Date(), 'yyyy-MM-dd')}T23:59`,
    })
    const tomorrow = taskWithDeadline(1)
    const later = taskWithDeadline(10)

    expect(isDueTodayTask(today)).toBe(true)
    expect(isUpcoming(tomorrow)).toBe(true)
    expect(isUpcoming(later)).toBe(false)
  })

  it('keeps archived and deleted tasks out of active categories', () => {
    const archived = { ...createTask({ title: 'Archived' }), status: 'archived' as const }
    const deleted = { ...createTask({ title: 'Deleted' }), deletedAt: new Date().toISOString() }

    expect(matchesTaskView(archived, 'all')).toBe(false)
    expect(matchesTaskView(archived, 'archived')).toBe(true)
    expect(matchesTaskView(deleted, 'all')).toBe(false)
  })

  it('calculates dashboard statistics', () => {
    const stats = getTaskStats([
      taskWithDeadline(-1),
      taskWithDeadline(1),
      { ...createTask({ title: 'Done', progress: 100 }), status: 'completed' as const },
      { ...createTask({ title: 'Old' }), status: 'archived' as const },
    ])

    expect(stats.total).toBe(3)
    expect(stats.pending).toBe(2)
    expect(stats.overdue).toBe(1)
    expect(stats.upcoming).toBe(1)
    expect(stats.completed).toBe(1)
    expect(stats.archived).toBe(1)
    expect(stats.completionRate).toBe(33)
  })

  it('sorts overdue and urgent tasks first', () => {
    const low = createTask({ title: 'Low', priority: 'low' })
    const urgent = createTask({ title: 'Urgent', priority: 'urgent' })
    const overdue = taskWithDeadline(-1)

    expect(sortTasks([low, urgent, overdue]).map((task) => task.title)).toEqual([
      'Task -1',
      'Urgent',
      'Low',
    ])
    expect(isPending(overdue)).toBe(true)
  })
})
