import { describe, expect, it } from 'vitest'
import { createTask } from './taskFactory'
import {
  applyTeamFilters,
  emptyTeamFilters,
  getMemberWorkload,
  getRecentActivity,
  getTeamStats,
} from './teamFilters'
import type { Task } from '../types/task'

function makeTask(overrides: Partial<Task> & { title: string }): Task {
  return { ...createTask({ title: overrides.title }), ...overrides }
}

const now = Date.now()
const overdue = new Date(now - 60 * 60 * 1000).toISOString()
const nextWeek = new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString()

const tasks: Task[] = [
  makeTask({
    id: 'a',
    title: 'Urgent assigned',
    priority: 'urgent',
    status: 'todo',
    progress: 25,
    assigneeIds: ['u1'],
    createdBy: 'u2',
    endAt: overdue,
  }),
  makeTask({
    id: 'b',
    title: 'Low upcoming',
    priority: 'low',
    status: 'in_progress',
    progress: 50,
    assigneeIds: ['u2'],
    createdBy: 'u2',
    endAt: nextWeek,
  }),
  makeTask({
    id: 'c',
    title: 'No deadline',
    priority: 'medium',
    status: 'completed',
    progress: 100,
    assigneeIds: [],
    createdBy: 'u1',
  }),
  makeTask({ id: 'd', title: 'Archived', status: 'archived', assigneeIds: ['u1'] }),
  makeTask({
    id: 'e',
    title: 'Deleted',
    deletedAt: new Date(now + 1000).toISOString(),
    createdAt: new Date(now + 1000).toISOString(),
    assigneeIds: ['u1'],
  }),
]

describe('team filters and dashboard stats', () => {
  it('filters by member, priority, status, deadline, and creator', () => {
    expect(applyTeamFilters(tasks, { ...emptyTeamFilters, memberId: 'u1' }).map((task) => task.id)).toEqual([
      'a',
      'd',
      'e',
    ])
    expect(applyTeamFilters(tasks, { ...emptyTeamFilters, priority: 'urgent' }).map((task) => task.id)).toEqual(['a'])
    expect(applyTeamFilters(tasks, { ...emptyTeamFilters, status: 'in_progress' }).map((task) => task.id)).toEqual(['b'])
    expect(applyTeamFilters(tasks, { ...emptyTeamFilters, deadline: 'overdue' }).map((task) => task.id)).toEqual(['a'])
    expect(applyTeamFilters(tasks, { ...emptyTeamFilters, deadline: 'week' }).map((task) => task.id)).toEqual(['b'])
    expect(applyTeamFilters(tasks, { ...emptyTeamFilters, deadline: 'none' }).map((task) => task.id)).toEqual(['c', 'd', 'e'])
    expect(applyTeamFilters(tasks, { ...emptyTeamFilters, creatorId: 'u2' }).map((task) => task.id)).toEqual(['a', 'b'])
  })

  it('calculates dashboard totals, workload, and recent activity', () => {
    expect(getTeamStats(tasks)).toMatchObject({
      total: 3,
      pending: 2,
      inProgress: 2,
      overdue: 1,
      completed: 1,
      archived: 1,
      progress: 58,
    })
    expect(getMemberWorkload(tasks, ['u1', 'u2'])).toEqual({ u1: 1, u2: 1 })

    const activity = getRecentActivity(tasks, 2)
    expect(activity).toHaveLength(2)
    expect(activity[0].createdAt >= activity[1].createdAt).toBe(true)
    expect(activity.every((item) => item.type === 'created')).toBe(true)
  })
})
