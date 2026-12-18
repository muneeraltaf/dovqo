import { beforeEach, describe, expect, it } from 'vitest'
import { resetStorage } from '../test/setup'
import { isArchived, matchesTaskView } from '../lib/taskFilters'
import { authService } from './authService'
import { LocalStorageAdapter } from './storage/LocalStorageAdapter'
import { taskService } from './taskService'
import type { Task } from '../types/task'

async function latest(id: string): Promise<Task> {
  const task = (await taskService.list()).find((item) => item.id === id)
  if (!task) throw new Error('Task not found')
  return task
}

beforeEach(async () => {
  resetStorage()
  await authService.register('You', 'you@example.com', 'password123')
})

describe('personal task service', () => {
  it('creates, reads, edits, and soft-deletes tasks', async () => {
    const created = await taskService.create({ title: 'Write tests', priority: 'high' })
    expect(created.title).toBe('Write tests')
    expect(created.status).toBe('todo')

    const edited = await taskService.edit(created, {
      title: 'Write better tests',
      description: 'Cover the core flows',
      priority: 'urgent',
      progress: 25,
      startAt: undefined,
      endAt: undefined,
    })
    expect(edited.title).toBe('Write better tests')
    expect(edited.description).toBe('Cover the core flows')
    expect(edited.priority).toBe('urgent')
    expect(edited.progress).toBe(25)
    expect(edited.version).toBe(2)
    expect(edited.updates.map((update) => update.type)).toEqual(['created', 'updated', 'progress'])

    const deleted = await taskService.remove(edited)
    expect(matchesTaskView(deleted, 'all')).toBe(false)
    expect(deleted.deletedAt).toBeTruthy()
  })

  it('creates tasks in the requested board status', async () => {
    const inProgress = await taskService.create({ title: 'Already started', status: 'in_progress' })
    expect(inProgress.status).toBe('in_progress')

    const completed = await taskService.create({ title: 'Done on arrival', status: 'completed' })
    expect(completed.status).toBe('completed')
    expect(completed.progress).toBe(100)

    const archived = await taskService.create({ title: 'Filed away', status: 'archived' })
    expect(isArchived(archived)).toBe(true)
    expect(archived.archivedAt).toBeTruthy()
  })

  it('rejects missing fields, invalid dates, reversed dates, and invalid progress', () => {
    expect(() => taskService.create({ title: '   ' })).toThrow(/title/i)
    expect(() =>
      taskService.create({ title: 'Invalid date', startAt: '2030-02-31T10:00' }),
    ).toThrow(/valid/i)
    expect(() =>
      taskService.create({
        title: 'Reversed',
        startAt: '2030-01-03T10:00',
        endAt: '2030-01-02T10:00',
      }),
    ).toThrow(/deadline/i)
    expect(() => taskService.create({ title: 'Bad progress', progress: 140 })).toThrow(/progress/i)
  })

  it('never overwrites progress history and completes at 100%', async () => {
    const created = await taskService.create({ title: 'Ship feature', progress: 10 })
    const halfway = await taskService.setProgress(created, 50, 'Halfway there')
    const done = await taskService.setProgress(halfway, 100, 'Finished')

    expect(done.status).toBe('completed')
    expect(done.completedAt).toBeTruthy()
    expect(done.updates[0].type).toBe('created')

    const progressUpdates = done.updates.filter((update) => update.type === 'progress')
    expect(progressUpdates).toHaveLength(2)
    expect(progressUpdates[0]).toMatchObject({
      previousProgress: 10,
      newProgress: 50,
      text: 'Halfway there',
    })
    expect(progressUpdates[1]).toMatchObject({
      previousProgress: 50,
      newProgress: 100,
      text: 'Finished',
    })
    expect(done.updates.some((update) => update.type === 'completed')).toBe(true)
  })

  it('appends comments and their history entries chronologically', async () => {
    const created = await taskService.create({ title: 'Review notes' })
    const first = await taskService.addComment(created, 'First comment')
    const second = await taskService.addComment(first, 'Second comment')

    expect(second.comments.map((comment) => comment.body)).toEqual(['First comment', 'Second comment'])
    expect(second.comments.every((comment) => comment.authorName === 'You')).toBe(true)
    expect(second.updates.filter((update) => update.type === 'comment')).toHaveLength(2)
    expect(second.updates.filter((update) => update.type === 'comment')[1].text).toBe('Second comment')
  })

  it('duplicates a task with a fresh identity and progress', async () => {
    const source = await taskService.create({ title: 'Plan release', progress: 60 })
    const copy = await taskService.duplicate(source)

    expect(copy.id).not.toBe(source.id)
    expect(copy.title).toBe('Plan release (copy)')
    expect(copy.progress).toBe(0)
    expect(copy.status).toBe('todo')
    expect(copy.duplicatedFromId).toBe(source.id)
    expect(copy.comments).toHaveLength(0)
    expect(copy.updates[0].type).toBe('duplicated')
  })

  it('toggles completion with a history entry', async () => {
    const created = await taskService.create({ title: 'Toggle me' })
    const completed = await taskService.toggleComplete(created)
    expect(completed.status).toBe('completed')
    expect(completed.progress).toBe(100)
    expect(completed.updates.at(-1)?.type).toBe('completed')

    const reopened = await taskService.toggleComplete(completed)
    expect(reopened.status).toBe('todo')
    expect(reopened.progress).toBe(99)
    expect(reopened.updates.at(-1)?.type).toBe('reopened')
  })

  it('moves tasks between board statuses with history', async () => {
    const created = await taskService.create({ title: 'Board task', progress: 20 })

    const inProgress = await taskService.setStatus(created, 'in_progress')
    expect(inProgress.status).toBe('in_progress')
    expect(inProgress.updates.at(-1)).toMatchObject({
      type: 'updated',
      message: 'Status changed to In progress',
    })

    const completed = await taskService.setStatus(inProgress, 'completed')
    expect(completed.status).toBe('completed')
    expect(completed.progress).toBe(100)
    expect(completed.completedAt).toBeTruthy()
    expect(completed.updates.at(-1)?.type).toBe('completed')

    const archived = await taskService.setStatus(completed, 'archived')
    expect(isArchived(archived)).toBe(true)

    const active = await taskService.setStatus(archived, 'blocked')
    expect(active.status).toBe('blocked')
    expect(active.archivedAt).toBeUndefined()
    expect(active.progress).toBe(99)
  })

  it('archives and restores tasks', async () => {
    const created = await taskService.create({ title: 'Archive me' })
    const archived = await taskService.archive(created)

    expect(isArchived(archived)).toBe(true)
    expect(matchesTaskView(archived, 'all')).toBe(false)
    expect(matchesTaskView(archived, 'archived')).toBe(true)

    const restored = await taskService.restore(archived)
    expect(isArchived(restored)).toBe(false)
    expect(matchesTaskView(restored, 'all')).toBe(true)
    expect(restored.archivedAt).toBeUndefined()
  })

  it('persists data so a new adapter reads the same tasks', async () => {
    const created = await taskService.create({ title: 'Survive a refresh' })
    const freshAdapter = new LocalStorageAdapter()
    const stored = await freshAdapter.list()

    expect(stored).toHaveLength(1)
    expect(stored[0].id).toBe(created.id)
    expect(stored[0].title).toBe('Survive a refresh')
    expect((await latest(created.id)).title).toBe('Survive a refresh')
  })

  it('persists prediction inputs and preserves the original deadline through edits', async () => {
    const created = await taskService.create({
      title: 'Plan delivery',
      endAt: '2030-01-15T09:00:00.000Z',
      category: 'Software Engineering',
      recurrence: 'weekly',
    })
    const edited = await taskService.edit(created, {
      title: created.title,
      endAt: '2030-01-19T09:00:00.000Z',
    })
    expect(edited.originalDueAt).toBe(created.endAt)
    expect(edited.category).toBe('Software Engineering')
    expect(edited.recurrence).toBe('weekly')
    const stored = (await new LocalStorageAdapter().list()).find((task) => task.id === created.id)
    expect(stored).toMatchObject({
      originalDueAt: created.endAt,
      endAt: edited.endAt,
      category: 'Software Engineering',
      recurrence: 'weekly',
    })
    const copy = await taskService.duplicate(edited)
    expect(copy.originalDueAt).toBe(edited.endAt)
    expect(copy.category).toBe(edited.category)
    expect(copy.recurrence).toBe(edited.recurrence)
  })

  it('requires authentication for task access', async () => {
    await taskService.create({ title: 'Private task' })
    authService.logout()

    await expect(taskService.list()).rejects.toThrow(/sign in/i)
    expect(() => taskService.create({ title: 'Blocked' })).toThrow(/sign in/i)
  })
})
