import { createId } from './id'
import type { Task, TaskDraft, TaskStatus, TaskUpdate } from '../types/task'

export const LOCAL_AUTHOR_ID = 'local-user'
export const LOCAL_AUTHOR_NAME = 'You'

export interface TaskAuthor {
  id: string
  name: string
}

export function createTask(draft: TaskDraft, author: TaskAuthor = { id: LOCAL_AUTHOR_ID, name: LOCAL_AUTHOR_NAME }): Task {
  const now = new Date().toISOString()
  const requestedStatus = draft.status
  const progress = requestedStatus === 'completed'
    ? 100
    : Math.min(100, Math.max(0, Math.round(draft.progress ?? 0)))
  const status: TaskStatus =
    requestedStatus === 'archived'
      ? 'archived'
      : requestedStatus === 'completed' || progress === 100
        ? 'completed'
        : requestedStatus ?? 'todo'
  const completed = status === 'completed'
  const archived = status === 'archived'
  const workspace = draft.workspace ?? 'personal'

  const updates: TaskUpdate[] = [
    {
      id: createId(),
      actorId: author.id,
      actorName: author.name,
      type: 'created',
      message: 'Task created',
      createdAt: now,
    },
  ]

  if (completed) {
    updates.push({
      id: createId(),
      actorId: author.id,
      actorName: author.name,
      type: 'completed',
      message: 'Task completed at 100% progress',
      previousProgress: 0,
      newProgress: 100,
      createdAt: now,
    })
  }

  if (archived) {
    updates.push({
      id: createId(),
      actorId: author.id,
      actorName: author.name,
      type: 'archived',
      message: 'Task created in Archived',
      createdAt: now,
    })
  }

  return {
    id: createId(),
    workspace,
    teamId: workspace === 'team' ? draft.teamId : undefined,
    ownerUserId: workspace === 'personal' ? author.id : undefined,
    createdBy: author.id,
    title: draft.title.trim(),
    description: draft.description?.trim() ?? '',
    startAt: draft.startAt,
    endAt: draft.endAt,
    originalDueAt: draft.endAt,
    priority: draft.priority ?? 'medium',
    category: draft.category,
    recurrence: draft.recurrence,
    progress,
    progressMode: draft.progressMode ?? 'manual',
    status,
    assigneeIds: workspace === 'team' ? [...(draft.assigneeIds ?? [])] : [],
    subtasks: [],
    comments: [],
    updates,
    completedAt: completed ? now : undefined,
    archivedAt: archived ? now : undefined,
    version: 1,
    createdAt: now,
    updatedAt: now,
  }
}
