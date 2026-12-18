import { createId } from '../lib/id'
import { createTask, LOCAL_AUTHOR_ID, LOCAL_AUTHOR_NAME, type TaskAuthor } from '../lib/taskFactory'
import { isCompleted } from '../lib/taskFilters'
import { TASK_STATUSES, TASK_STATUS_LABELS } from '../lib/taskLabels'
import { hasPermission, type TeamPermission } from '../lib/permissions'
import { descendantIds, getSubtaskStats } from '../lib/subtasks'
import { hasValidationErrors, validateTaskDraft } from '../lib/taskValidation'
import { authService } from './authService'
import { teamService } from './teamService'
import { taskStorage } from './storage'
import type {
  DuplicateOptions,
  ProgressMode,
  Subtask,
  Task,
  TaskComment,
  TaskDraft,
  TaskStatus,
  TaskUpdate,
  TaskUpdateType,
} from '../types/task'
import type { User } from '../types/user'

type MutationKind = 'view' | 'edit' | 'assign' | 'archive' | 'delete' | 'comment' | 'progress'

export const DEFAULT_DUPLICATE_OPTIONS: DuplicateOptions = {
  description: true,
  dates: true,
  priority: true,
  subtasks: true,
  assignments: false,
}

function requireUser(): User {
  const user = authService.currentUser()
  if (!user) throw new Error('Please sign in to continue.')
  return user
}

function actor(): TaskAuthor {
  const user = authService.currentUser()
  return user ? { id: user.id, name: user.name } : { id: LOCAL_AUTHOR_ID, name: LOCAL_AUTHOR_NAME }
}

function makeUpdate(
  type: TaskUpdateType,
  message: string,
  extra: Partial<Pick<TaskUpdate, 'text' | 'previousProgress' | 'newProgress'>> = {},
): TaskUpdate {
  return {
    id: createId(),
    actorId: actor().id,
    actorName: actor().name,
    type,
    message,
    ...extra,
    createdAt: new Date().toISOString(),
  }
}

function commit(task: Task, changes: Partial<Task>, updates: TaskUpdate[]): Promise<Task> {
  return taskStorage.save({
    ...task,
    ...changes,
    id: task.id,
    createdAt: task.createdAt,
    updates: [...task.updates, ...updates],
    updatedAt: new Date().toISOString(),
    version: task.version + 1,
  })
}

function clampProgress(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)))
}

function assertCan(task: Task, kind: MutationKind): void {
  const user = requireUser()
  if (task.workspace === 'personal') {
    if (task.ownerUserId !== user.id) throw new Error('Task not found.')
    return
  }

  const teamId = task.teamId ?? ''
  const role = teamService.getRole(teamId, user.id)
  if (!role) throw new Error('Task not found.')
  if (kind === 'view' || kind === 'comment' || kind === 'progress') return

  const isOwn = task.createdBy === user.id || task.assigneeIds.includes(user.id)
  const anyPermission: Record<'edit' | 'assign' | 'archive' | 'delete', TeamPermission> = {
    edit: 'task:edit:any',
    assign: 'task:assign:any',
    archive: 'task:archive:any',
    delete: 'task:delete:any',
  }
  const ownPermission: Record<'edit' | 'assign' | 'archive' | 'delete', TeamPermission> = {
    edit: 'task:edit:own',
    assign: 'task:assign:own',
    archive: 'task:archive:own',
    delete: 'task:delete:own',
  }
  if (!hasPermission(role, anyPermission[kind]) && !(isOwn && hasPermission(role, ownPermission[kind]))) {
    throw new Error('You do not have permission to do that.')
  }
}

function assertMemberIds(teamId: string, memberIds: string[]): void {
  const valid = new Set(teamService.listMembers(teamId).map((member) => member.userId))
  if (memberIds.some((id) => !valid.has(id))) {
    throw new Error('Tasks can only be assigned to members of this workspace.')
  }
}

function assertTeamCreate(teamId: string | undefined, memberIds: string[]): void {
  const user = requireUser()
  if (!teamId) throw new Error('Choose a team workspace.')
  if (!teamService.isMember(teamId, user.id)) throw new Error('You are not a member of that workspace.')
  if (!teamService.can(teamId, user.id, 'task:create')) throw new Error('You do not have permission to create tasks.')
  assertMemberIds(teamId, memberIds)
}

function applyCalculatedProgress(task: Task, changes: Partial<Task>, updates: TaskUpdate[]): void {
  if ((changes.progressMode ?? task.progressMode) !== 'calculated') return
  const subtasks = changes.subtasks ?? task.subtasks
  if (subtasks.length === 0) return

  const progress = getSubtaskStats(subtasks).progress
  changes.progress = progress
  const status = changes.status ?? task.status
  if (status === 'archived') return

  if (progress === 100 && task.progress < 100) {
    changes.status = 'completed'
    changes.completedAt = new Date().toISOString()
    updates.push(makeUpdate('completed', 'Task completed at 100% progress'))
  } else if (progress < 100 && (changes.status ?? task.status) === 'completed') {
    changes.status = 'todo'
    changes.completedAt = undefined
    updates.push(makeUpdate('reopened', 'Task reopened'))
  }
}

function assigneeUpdate(previous: string[], next: string[]): TaskUpdate | null {
  if (previous.length === next.length && previous.every((id, index) => id === next[index])) return null
  const names = next
    .map((id) => authService.listUsers().find((user) => user.id === id)?.name)
    .filter((name): name is string => Boolean(name))
  return makeUpdate('assigned', `Assigned to ${names.length > 0 ? names.join(', ') : 'no one'}`, {
    text: names.join(', ') || undefined,
  })
}

export const taskService = {
  list: async () => {
    const user = requireUser()
    const tasks = await taskStorage.list()
    const teamIds = new Set(teamService.listTeamsForUser(user.id).map((team) => team.id))
    return tasks.filter(
      (task) =>
        (task.workspace === 'personal' && task.ownerUserId === user.id) ||
        (task.workspace === 'team' && Boolean(task.teamId) && teamIds.has(task.teamId!)),
    )
  },

  create: (draft: TaskDraft) => {
    const errors = validateTaskDraft(draft)
    if (hasValidationErrors(errors)) throw new Error(Object.values(errors)[0] ?? 'Enter valid task details.')
    const user = requireUser()
    const workspace = draft.workspace ?? 'personal'

    if (workspace === 'team') {
      assertTeamCreate(draft.teamId, draft.assigneeIds ?? [])
    }

    const task = createTask(draft, { id: user.id, name: user.name })
    if (workspace === 'team' && draft.assigneeIds?.length) {
      task.updates.push(
        makeUpdate(
          'assigned',
          `Assigned to ${draft.assigneeIds
            .map((id) => authService.listUsers().find((item) => item.id === id)?.name)
            .filter(Boolean)
            .join(', ')}`,
        ),
      )
    }
    return taskStorage.save(task)
  },

  edit: (task: Task, draft: TaskDraft) => {
    const errors = validateTaskDraft(draft)
    if (hasValidationErrors(errors)) throw new Error(Object.values(errors)[0] ?? 'Enter valid task details.')
    assertCan(task, 'edit')

    const nextProgress = clampProgress(draft.progress ?? task.progress)
    const nextMode: ProgressMode = draft.progressMode ?? task.progressMode ?? 'manual'
    const nextAssignees = draft.assigneeIds ?? task.assigneeIds
    const nextCategory = 'category' in draft ? draft.category : task.category
    const nextRecurrence = 'recurrence' in draft ? draft.recurrence : task.recurrence
    if (task.workspace === 'team' && draft.assigneeIds && task.teamId) {
      assertCan(task, 'assign')
      assertMemberIds(task.teamId, nextAssignees)
    }

    const changedDetails: string[] = []
    if (draft.title.trim() !== task.title) changedDetails.push('title')
    if ((draft.description ?? '').trim() !== task.description) changedDetails.push('description')
    if (draft.startAt !== task.startAt) changedDetails.push('start date')
    if (draft.endAt !== task.endAt) changedDetails.push('deadline')
    if ((draft.priority ?? task.priority) !== task.priority) changedDetails.push('priority')
    if (nextCategory !== task.category) changedDetails.push('category')
    if (nextRecurrence !== task.recurrence) changedDetails.push('recurrence')

    const updates: TaskUpdate[] = []
    if (changedDetails.length > 0) updates.push(makeUpdate('updated', `Updated ${changedDetails.join(', ')}`))

    const assignmentChange = assigneeUpdate(task.assigneeIds, nextAssignees)
    if (assignmentChange) updates.push(assignmentChange)

    if (nextMode !== (task.progressMode ?? 'manual')) {
      updates.push(
        makeUpdate(
          'updated',
          nextMode === 'calculated' ? 'Progress now calculated from subtasks' : 'Progress now set manually',
        ),
      )
    }

    if (nextMode === 'manual' && nextProgress !== task.progress) {
      updates.push(
        makeUpdate('progress', `Progress changed from ${task.progress}% to ${nextProgress}%`, {
          previousProgress: task.progress,
          newProgress: nextProgress,
        }),
      )
    }

    let status = task.status
    let completedAt = task.completedAt
    const changes: Partial<Task> = {
      title: draft.title.trim(),
      description: (draft.description ?? '').trim(),
      startAt: draft.startAt,
      endAt: draft.endAt,
      originalDueAt: task.originalDueAt ?? task.endAt ?? draft.endAt,
      priority: draft.priority ?? task.priority,
      category: nextCategory,
      recurrence: nextRecurrence,
      progress: nextProgress,
      progressMode: nextMode,
      assigneeIds: nextAssignees,
      status,
      completedAt,
    }

    applyCalculatedProgress(task, changes, updates)
    if (changes.progressMode !== 'calculated') {
      if (changes.progress === 100 && task.progress < 100 && task.status !== 'archived') {
        changes.status = 'completed'
        changes.completedAt = new Date().toISOString()
        updates.push(
          makeUpdate('completed', 'Task completed at 100% progress', {
            previousProgress: task.progress,
            newProgress: 100,
          }),
        )
      } else if ((changes.progress ?? 0) < 100 && task.status === 'completed') {
        changes.status = 'todo'
        changes.completedAt = undefined
        updates.push(
          makeUpdate('reopened', 'Task reopened', {
            previousProgress: task.progress,
            newProgress: changes.progress,
          }),
        )
      }
    }

    return commit(task, changes, updates)
  },

  update: (task: Task, draft: TaskDraft) => taskService.edit(task, draft),

  setProgress: (task: Task, progress: number, note?: string) => {
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
      throw new Error('Progress must be between 0% and 100%.')
    }
    assertCan(task, 'progress')
    if (task.progressMode === 'calculated') {
      throw new Error('This task uses calculated progress. Update its subtasks instead.')
    }

    const nextProgress = clampProgress(progress)
    const trimmedNote = note?.trim().slice(0, 500) ?? ''
    if (nextProgress === task.progress && !trimmedNote) return Promise.resolve(task)

    const updates: TaskUpdate[] = [
      makeUpdate(
        'progress',
        trimmedNote || `Progress changed from ${task.progress}% to ${nextProgress}%`,
        {
          text: trimmedNote || undefined,
          previousProgress: task.progress,
          newProgress: nextProgress,
        },
      ),
    ]

    let status = task.status
    let completedAt = task.completedAt
    if (task.status !== 'archived') {
      if (nextProgress === 100 && task.progress < 100) {
        status = 'completed'
        completedAt = new Date().toISOString()
        updates.push(makeUpdate('completed', 'Task completed at 100% progress'))
      } else if (nextProgress < 100 && task.status === 'completed') {
        status = 'todo'
        completedAt = undefined
        updates.push(makeUpdate('reopened', 'Task reopened'))
      }
    }

    return commit(task, { progress: nextProgress, status, completedAt }, updates)
  },

  addComment: (task: Task, body: string) => {
    const trimmed = body.trim()
    if (!trimmed) throw new Error('Write a comment before saving.')
    if (trimmed.length > 2000) throw new Error('Comments must be under 2000 characters.')
    assertCan(task, 'comment')

    const comment: TaskComment = {
      id: createId(),
      authorId: actor().id,
      authorName: actor().name,
      body: trimmed,
      createdAt: new Date().toISOString(),
    }
    return commit(
      task,
      { comments: [...task.comments, comment] },
      [makeUpdate('comment', `${actor().name} added a comment`, { text: trimmed })],
    )
  },

  toggleComplete: (task: Task) => {
    assertCan(task, 'progress')
    const completing = task.status !== 'completed'
    const now = new Date().toISOString()
    const nextProgress = completing ? 100 : Math.min(task.progress, 99)
    const subtasks = task.progressMode === 'calculated'
      ? task.subtasks.map((item) => ({ ...item, completed: completing, progress: completing ? 100 : 0, updatedAt: now }))
      : task.subtasks

    return commit(
      task,
      {
        status: completing ? 'completed' : 'todo',
        progress: nextProgress,
        completedAt: completing ? now : undefined,
        archivedAt: undefined,
        subtasks,
      },
      [
        makeUpdate(
          completing ? 'completed' : 'reopened',
          completing ? 'Task marked as completed' : 'Task reopened',
          { previousProgress: task.progress, newProgress: nextProgress },
        ),
      ],
    )
  },

  archive: (task: Task) => {
    assertCan(task, 'archive')
    return commit(
      task,
      { status: 'archived', archivedAt: new Date().toISOString() },
      [makeUpdate('archived', 'Task archived')],
    )
  },

  restore: (task: Task) => {
    assertCan(task, 'archive')
    const status = task.progress === 100 || task.completedAt ? 'completed' : 'todo'
    return commit(task, { status, archivedAt: undefined }, [makeUpdate('restored', 'Task restored from archive')])
  },

  setStatus: (task: Task, status: TaskStatus) => {
    if (!TASK_STATUSES.includes(status)) throw new Error('Unknown task status.')
    if (task.status === status) return Promise.resolve(task)

    const now = new Date().toISOString()
    const changes: Partial<Task> = { status }
    const updates: TaskUpdate[] = []
    const movingToArchive = status === 'archived'
    const movingFromArchive = task.status === 'archived'
    const completing = status === 'completed' && task.status !== 'completed'
    const reopening = task.status === 'completed' && status !== 'completed'

    if (movingToArchive) {
      assertCan(task, 'archive')
      changes.archivedAt = now
      updates.push(makeUpdate('archived', 'Task moved to Archived'))
    } else if (movingFromArchive) {
      assertCan(task, 'archive')
      changes.archivedAt = undefined
      changes.completedAt = completing ? now : undefined
      updates.push(makeUpdate('restored', `Task moved to ${TASK_STATUS_LABELS[status]}`))
    } else {
      assertCan(task, 'edit')
      changes.completedAt = completing ? now : undefined
      updates.push(
        makeUpdate(
          completing ? 'completed' : reopening ? 'reopened' : 'updated',
          completing
            ? 'Task moved to Completed'
            : reopening
              ? `Task moved to ${TASK_STATUS_LABELS[status]}`
              : `Status changed to ${TASK_STATUS_LABELS[status]}`,
        ),
      )
    }

    if (completing) {
      changes.progress = 100
      if (task.progressMode === 'calculated') {
        changes.subtasks = task.subtasks.map((item) => ({ ...item, completed: true, progress: 100, updatedAt: now }))
      }
    } else if (reopening) {
      changes.progress = Math.min(task.progress, 99)
      if (task.progressMode === 'calculated') {
        changes.subtasks = task.subtasks.map((item) => ({ ...item, completed: false, progress: 0, updatedAt: now }))
      }
    }

    return commit(task, changes, updates)
  },

  duplicateWithOptions: (task: Task, options: DuplicateOptions) => {
    assertCan(task, 'view')
    const user = requireUser()
    const workspace = task.workspace
    if (workspace === 'team') {
      assertTeamCreate(task.teamId, options.assignments ? task.assigneeIds : [])
    }

    const draft: TaskDraft = {
      title: `${task.title} (copy)`,
      description: options.description ? task.description : '',
      startAt: options.dates ? task.startAt : undefined,
      endAt: options.dates ? task.endAt : undefined,
      priority: options.priority ? task.priority : 'medium',
      category: task.category,
      recurrence: task.recurrence,
      progress: 0,
      workspace,
      teamId: task.teamId,
      assigneeIds: options.assignments ? [...task.assigneeIds] : [],
      progressMode: options.subtasks && task.progressMode === 'calculated' ? 'calculated' : 'manual',
    }
    const copy = createTask(draft, { id: user.id, name: user.name })
    const now = new Date().toISOString()
    copy.subtasks = options.subtasks
      ? task.subtasks.map((subtask) => ({
          ...subtask,
          id: createId(),
          createdAt: now,
          updatedAt: now,
          completed: false,
          progress: 0,
        }))
      : []
    // Nested subtasks must be re-parented to the new ids.
    if (options.subtasks && task.subtasks.length > 0) {
      const idMap = new Map(task.subtasks.map((oldItem, index) => [oldItem.id, copy.subtasks[index].id]))
      copy.subtasks = copy.subtasks.map((subtask) => ({
        ...subtask,
        parentId: subtask.parentId ? idMap.get(subtask.parentId) : undefined,
      }))
    }
    copy.duplicatedFromId = task.id
    copy.updates = [makeUpdate('duplicated', `Duplicated from "${task.title}"`)]

    if (copy.progressMode === 'calculated') {
      copy.progress = getSubtaskStats(copy.subtasks).progress
    }
    return taskStorage.save(copy)
  },

  duplicate: (task: Task, options: DuplicateOptions = DEFAULT_DUPLICATE_OPTIONS) =>
    taskService.duplicateWithOptions(task, options),

  remove: (task: Task) => {
    assertCan(task, 'delete')
    return commit(task, { deletedAt: new Date().toISOString() }, [makeUpdate('deleted', 'Task deleted')])
  },

  clearCompleted: async (tasks: Task[]) => {
    await Promise.all(tasks.filter(isCompleted).map((task) => taskService.archive(task)))
  },

  setAssignees: (task: Task, memberIds: string[]) => {
    assertCan(task, 'assign')
    if (task.workspace !== 'team' || !task.teamId) throw new Error('Only team tasks can be assigned.')
    assertMemberIds(task.teamId, memberIds)
    const update = assigneeUpdate(task.assigneeIds, memberIds)
    return commit(task, { assigneeIds: [...memberIds] }, update ? [update] : [])
  },

  addSubtask: (task: Task, title: string, parentId?: string) => {
    assertCan(task, 'edit')
    const trimmed = title.trim()
    if (!trimmed) throw new Error('Enter a subtask title.')
    if (trimmed.length > 160) throw new Error('Keep subtask titles under 160 characters.')

    const now = new Date().toISOString()
    const subtask: Subtask = {
      id: createId(),
      title: trimmed,
      completed: false,
      progress: 0,
      parentId: parentId && task.subtasks.some((item) => item.id === parentId) ? parentId : undefined,
      createdAt: now,
      updatedAt: now,
    }
    const changes: Partial<Task> = { subtasks: [...task.subtasks, subtask] }
    const updates = [makeUpdate('subtask', `Added subtask "${trimmed}"`)]
    applyCalculatedProgress(task, changes, updates)
    return commit(task, changes, updates)
  },

  setSubtaskProgress: (task: Task, subtaskId: string, progress: number) => {
    assertCan(task, 'progress')
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
      throw new Error('Progress must be between 0% and 100%.')
    }
    const target = task.subtasks.find((item) => item.id === subtaskId)
    if (!target) throw new Error('Subtask not found.')

    const value = clampProgress(progress)
    const subtasks = task.subtasks.map((item) =>
      item.id === subtaskId
        ? { ...item, progress: value, completed: value === 100, updatedAt: new Date().toISOString() }
        : item,
    )
    const changes: Partial<Task> = { subtasks }
    const updates = [
      makeUpdate('subtask', `${target.title} progress: ${target.progress}% → ${value}%`, {
        previousProgress: target.progress,
        newProgress: value,
      }),
    ]
    applyCalculatedProgress(task, changes, updates)
    return commit(task, changes, updates)
  },

  toggleSubtask: (task: Task, subtaskId: string) => {
    const target = task.subtasks.find((item) => item.id === subtaskId)
    if (!target) throw new Error('Subtask not found.')
    return taskService.setSubtaskProgress(task, subtaskId, target.completed || target.progress === 100 ? 0 : 100)
  },

  deleteSubtask: (task: Task, subtaskId: string) => {
    assertCan(task, 'edit')
    const target = task.subtasks.find((item) => item.id === subtaskId)
    if (!target) throw new Error('Subtask not found.')
    const removed = new Set([subtaskId, ...descendantIds(task.subtasks, subtaskId)])
    const changes: Partial<Task> = { subtasks: task.subtasks.filter((item) => !removed.has(item.id)) }
    const updates = [makeUpdate('subtask', `Removed subtask "${target.title}"`)]
    applyCalculatedProgress(task, changes, updates)
    return commit(task, changes, updates)
  },

  setProgressMode: (task: Task, mode: ProgressMode) => {
    assertCan(task, 'edit')
    if ((task.progressMode ?? 'manual') === mode) return Promise.resolve(task)
    const changes: Partial<Task> = { progressMode: mode }
    const updates = [
      makeUpdate(
        'updated',
        mode === 'calculated' ? 'Progress now calculated from subtasks' : 'Progress now set manually',
      ),
    ]
    if (mode === 'calculated') {
      applyCalculatedProgress(task, changes, updates)
    } else if (task.subtasks.length > 0) {
      changes.progress = getSubtaskStats(task.subtasks).progress
    }
    return commit(task, changes, updates)
  },

  subscribe: (listener: (tasks: Task[]) => void) => taskStorage.subscribe(listener),
}
