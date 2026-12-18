import { createId } from '../../lib/id'
import { TASK_CATEGORIES, TASK_RECURRENCES } from '../../types/task'
import type {
  Priority,
  Subtask,
  Task,
  TaskCategory,
  TaskComment,
  TaskRecurrence,
  TaskStatus,
  TaskUpdate,
  TaskUpdateType,
} from '../../types/task'
import type { TaskStorage } from './StorageAdapter'

const TASKS_KEY = 'todo-app.tasks.v2'
const LEGACY_TASKS_KEY = 'todo-app.tasks.v1'
const TASKS_EVENT = 'taskflow:store:todo-app.tasks.v2'

const priorities: Priority[] = ['urgent', 'high', 'medium', 'low']
const statuses: TaskStatus[] = ['todo', 'in_progress', 'blocked', 'completed', 'archived']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function optionalDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return undefined
  return new Date(value).toISOString()
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

const updateTypes: TaskUpdateType[] = [
  'created',
  'updated',
  'progress',
  'comment',
  'completed',
  'reopened',
  'archived',
  'restored',
  'duplicated',
  'deleted',
  'assigned',
  'subtask',
]

function normalizeComments(value: unknown): TaskComment[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.body !== 'string') return []
    return [
      {
        id: optionalString(item.id) ?? createId(),
        authorId: optionalString(item.authorId) ?? 'local-user',
        authorName: optionalString(item.authorName) ?? 'You',
        body: item.body,
        createdAt: optionalDate(item.createdAt) ?? new Date().toISOString(),
      },
    ]
  })
}

function normalizeUpdates(value: unknown): TaskUpdate[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.message !== 'string') return []
    return [
      {
        id: optionalString(item.id) ?? createId(),
        actorId: optionalString(item.actorId) ?? 'local-user',
        actorName: optionalString(item.actorName) ?? 'You',
        type: updateTypes.includes(item.type as TaskUpdateType) ? (item.type as TaskUpdateType) : 'updated',
        message: item.message,
        text: optionalString(item.text),
        previousProgress: typeof item.previousProgress === 'number' ? item.previousProgress : undefined,
        newProgress: typeof item.newProgress === 'number' ? item.newProgress : undefined,
        createdAt: optionalDate(item.createdAt) ?? new Date().toISOString(),
      },
    ]
  })
}

function normalizeSubtasks(value: unknown): Subtask[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.title !== 'string') return []
    return [
      {
        id: optionalString(item.id) ?? createId(),
        title: item.title,
        completed: Boolean(item.completed),
        progress: Math.min(100, Math.max(0, Number(item.progress) || (item.completed ? 100 : 0))),
        parentId: optionalString(item.parentId),
        createdAt: optionalDate(item.createdAt) ?? new Date().toISOString(),
        updatedAt: optionalDate(item.updatedAt) ?? optionalDate(item.createdAt) ?? new Date().toISOString(),
      },
    ]
  })
}

function normalizeTask(value: unknown): Task | null {
  if (!isRecord(value) || typeof value.title !== 'string') return null

  const now = new Date().toISOString()
  const priority = priorities.includes(value.priority as Priority)
    ? (value.priority as Priority)
    : 'medium'
  const status = statuses.includes(value.status as TaskStatus)
    ? (value.status as TaskStatus)
    : 'todo'

  return {
    id: optionalString(value.id) ?? createId(),
    workspace: value.workspace === 'team' ? 'team' : 'personal',
    teamId: optionalString(value.teamId),
    ownerUserId: optionalString(value.ownerUserId),
    createdBy: optionalString(value.createdBy) ?? 'local-user',
    title: value.title,
    description: optionalString(value.description) ?? '',
    startAt: optionalDate(value.startAt),
    endAt: optionalDate(value.endAt),
    originalDueAt: optionalDate(value.originalDueAt) ?? optionalDate(value.endAt),
    priority,
    category: TASK_CATEGORIES.includes(value.category as TaskCategory) ? value.category as TaskCategory : undefined,
    recurrence: TASK_RECURRENCES.includes(value.recurrence as TaskRecurrence) ? value.recurrence as TaskRecurrence : undefined,
    progress: Math.min(100, Math.max(0, Number(value.progress) || 0)),
    progressMode: value.progressMode === 'calculated' ? 'calculated' : 'manual',
    status,
    assigneeIds: stringArray(value.assigneeIds),
    subtasks: normalizeSubtasks(value.subtasks),
    comments: normalizeComments(value.comments),
    updates: normalizeUpdates(value.updates),
    completedAt: optionalDate(value.completedAt),
    archivedAt: optionalDate(value.archivedAt),
    deletedAt: optionalDate(value.deletedAt),
    duplicatedFromId: optionalString(value.duplicatedFromId),
    version: Number(value.version) || 1,
    createdAt: optionalDate(value.createdAt) ?? now,
    updatedAt: optionalDate(value.updatedAt) ?? now,
  }
}

function migrateLegacyTasks(): Task[] {
  const raw = localStorage.getItem(LEGACY_TASKS_KEY)
  if (!raw) return []

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed.flatMap((item) => {
      if (!isRecord(item) || typeof item.text !== 'string') return []
      const createdAt = optionalDate(String(item.createdAt ?? '')) ?? new Date().toISOString()
      const completed = Boolean(item.completed)
      return [
        {
          ...createPlaceholder(),
          id: optionalString(item.id) ?? createId(),
          title: item.text,
          status: completed ? 'completed' : 'todo',
          completedAt: completed ? createdAt : undefined,
          progress: completed ? 100 : 0,
          createdAt,
          updatedAt: createdAt,
        } satisfies Task,
      ]
    })
  } catch {
    return []
  }
}

function createPlaceholder(): Task {
  const now = new Date().toISOString()
  return {
    id: createId(),
    workspace: 'personal',
    createdBy: 'local-user',
    title: '',
    description: '',
    priority: 'medium',
    progress: 0,
    progressMode: 'manual',
    status: 'todo',
    assigneeIds: [],
    subtasks: [],
    comments: [],
    updates: [],
    version: 1,
    createdAt: now,
    updatedAt: now,
  }
}

export class LocalStorageAdapter implements TaskStorage {
  private listeners = new Set<(tasks: Task[]) => void>()

  private read(): Task[] {
    try {
      const raw = localStorage.getItem(TASKS_KEY)
      if (raw !== null) {
        const parsed: unknown = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          return parsed.map(normalizeTask).filter((task): task is Task => task !== null)
        }
      }

      const migrated = migrateLegacyTasks()
      if (migrated.length > 0) this.write(migrated)
      return migrated
    } catch {
      return []
    }
  }

  private write(tasks: Task[]): void {
    try {
      localStorage.setItem(TASKS_KEY, JSON.stringify(tasks))
    } catch {
      // Storage may be unavailable; mutations still work in memory for this session.
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(TASKS_EVENT))
  }

  private notify(): void {
    const tasks = this.read()
    this.listeners.forEach((listener) => listener(tasks))
  }

  async list(): Promise<Task[]> {
    return this.read()
  }

  async save(task: Task): Promise<Task> {
    const tasks = this.read()
    const index = tasks.findIndex((item) => item.id === task.id)
    if (index === -1) {
      tasks.unshift(task)
    } else {
      tasks[index] = task
    }
    this.write(tasks)
    this.notify()
    return task
  }

  async remove(id: string): Promise<void> {
    this.write(this.read().filter((task) => task.id !== id))
    this.notify()
  }

  subscribe(listener: (tasks: Task[]) => void): () => void {
    this.listeners.add(listener)

    const handleStorage = (event: StorageEvent) => {
      if (event.key === TASKS_KEY || event.key === LEGACY_TASKS_KEY) this.notify()
    }
    const handleLocal = () => this.notify()
    window.addEventListener('storage', handleStorage)
    window.addEventListener(TASKS_EVENT, handleLocal)

    return () => {
      this.listeners.delete(listener)
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener(TASKS_EVENT, handleLocal)
    }
  }
}
