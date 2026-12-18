export type Workspace = 'personal' | 'team'

export type Priority = 'urgent' | 'high' | 'medium' | 'low'

export const TASK_CATEGORIES = [
  'Data Engineering & AI',
  'DevOps & Infrastructure',
  'Finance & Compliance',
  'Marketing & Content',
  'Operations',
  'Product Design',
  'Quality Assurance',
  'Software Engineering',
] as const
export type TaskCategory = typeof TASK_CATEGORIES[number]

export const TASK_RECURRENCES = ['non-recurring', 'daily', 'weekly', 'bi-weekly', 'monthly'] as const
export type TaskRecurrence = typeof TASK_RECURRENCES[number]

export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'completed' | 'archived'

export type TaskView = 'all' | 'pending' | 'overdue' | 'completed' | 'archived'

export type ProgressMode = 'manual' | 'calculated'

export type TaskUpdateType =
  | 'created'
  | 'updated'
  | 'progress'
  | 'comment'
  | 'completed'
  | 'reopened'
  | 'archived'
  | 'restored'
  | 'duplicated'
  | 'deleted'
  | 'assigned'
  | 'subtask'

export interface Subtask {
  id: string
  title: string
  completed: boolean
  progress: number
  parentId?: string
  createdAt: string
  updatedAt: string
}

export interface TaskComment {
  id: string
  authorId: string
  authorName: string
  body: string
  createdAt: string
}

export interface TaskUpdate {
  id: string
  actorId: string
  actorName: string
  type: TaskUpdateType
  message: string
  text?: string
  previousProgress?: number
  newProgress?: number
  createdAt: string
}

export interface Task {
  id: string
  workspace: Workspace
  teamId?: string
  ownerUserId?: string
  createdBy: string

  title: string
  description: string
  startAt?: string
  endAt?: string
  originalDueAt?: string
  priority: Priority
  category?: TaskCategory
  recurrence?: TaskRecurrence
  progress: number
  progressMode: ProgressMode
  status: TaskStatus

  assigneeIds: string[]
  subtasks: Subtask[]
  comments: TaskComment[]
  updates: TaskUpdate[]

  completedAt?: string
  archivedAt?: string
  deletedAt?: string
  duplicatedFromId?: string

  version: number
  createdAt: string
  updatedAt: string
}

export interface TaskDraft {
  title: string
  description?: string
  startAt?: string
  endAt?: string
  priority?: Priority
  category?: TaskCategory
  recurrence?: TaskRecurrence
  progress?: number
  status?: TaskStatus
  workspace?: Workspace
  teamId?: string
  assigneeIds?: string[]
  progressMode?: ProgressMode
}

export interface DuplicateOptions {
  description: boolean
  dates: boolean
  priority: boolean
  subtasks: boolean
  assignments: boolean
}

export interface TaskActions {
  onOpen: (task: Task) => void
  onCreate?: (status: TaskStatus) => void
  onToggle: (task: Task) => void | Promise<void>
  onEdit: (task: Task) => void
  onArchive: (task: Task) => void
  onRestore: (task: Task) => void | Promise<void>
  onStatusChange?: (task: Task, status: TaskStatus) => void | Promise<void>
  onDelete: (task: Task) => void
  onDuplicate: (task: Task) => void
  onProgress: (task: Task, progress: number, note?: string) => void | Promise<void>
  onComment: (task: Task, body: string) => void | Promise<void>
  onAssign?: (task: Task, memberIds: string[]) => void | Promise<void>
  onAddSubtask?: (task: Task, title: string, parentId?: string) => void | Promise<void>
  onToggleSubtask?: (task: Task, subtaskId: string) => void | Promise<void>
  onDeleteSubtask?: (task: Task, subtaskId: string) => void | Promise<void>
  onProgressMode?: (task: Task, mode: ProgressMode) => void | Promise<void>
}

export type TeamTaskFilterField = 'member' | 'priority' | 'status' | 'deadline' | 'creator'
