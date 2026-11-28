import { useMemo, useState, type MouseEvent } from 'react'
import { useAuth } from '../app/providers/AuthProvider'
import { useTaskData } from '../app/providers/TasksProvider'
import { useTeam } from '../app/providers/TeamProvider'
import { teamService } from '../services/teamService'
import type {
  DuplicateOptions,
  ProgressMode,
  Task,
  TaskActions,
  TaskDraft,
  TaskStatus,
  Workspace,
} from '../types/task'

export type ConfirmKind = 'delete' | 'archive' | 'clear-completed' | 'remove-member' | 'leave-team' | 'delete-team'

export interface ConfirmRequest {
  kind: ConfirmKind
  task?: Task
  userId?: string
}

export interface ManagerScope {
  workspace?: Workspace
  teamId?: string
}

export function useTaskManager(scope: ManagerScope = {}) {
  const { user } = useAuth()
  const team = useTeam()
  const data = useTaskData()
  const [formOpen, setFormOpen] = useState(false)
  const [createStatus, setCreateStatus] = useState<TaskStatus>('todo')
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null)
  const [duplicateTaskId, setDuplicateTaskId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  const editingTask = data.tasks.find((task) => task.id === editingTaskId) ?? null
  const detailTask = data.tasks.find((task) => task.id === detailTaskId) ?? null
  const duplicateTask = data.tasks.find((task) => task.id === duplicateTaskId) ?? null
  const createWorkspace = scope.workspace ?? 'personal'
  const createTeamId = createWorkspace === 'team' ? (scope.teamId ?? team.currentTeamId ?? undefined) : undefined

  function permissionsFor(task: Task) {
    if (task.workspace === 'personal') {
      return { edit: true, assign: false, archive: true, remove: true, subtask: true }
    }
    const role = task.teamId && user ? teamService.getRole(task.teamId, user.id) : null
    const own = task.createdBy === user?.id || task.assigneeIds.includes(user?.id ?? '')
    return {
      edit: teamService.can(task.teamId ?? '', user?.id ?? '', 'task:edit:any') ||
        (own && teamService.can(task.teamId ?? '', user?.id ?? '', 'task:edit:own')),
      assign: teamService.can(task.teamId ?? '', user?.id ?? '', 'task:assign:any') ||
        (own && teamService.can(task.teamId ?? '', user?.id ?? '', 'task:assign:own')),
      archive: teamService.can(task.teamId ?? '', user?.id ?? '', 'task:archive:any') ||
        (own && teamService.can(task.teamId ?? '', user?.id ?? '', 'task:archive:own')),
      remove: teamService.can(task.teamId ?? '', user?.id ?? '', 'task:delete:any') ||
        (own && teamService.can(task.teamId ?? '', user?.id ?? '', 'task:delete:own')),
      subtask: teamService.can(task.teamId ?? '', user?.id ?? '', 'task:edit:any') ||
        (own && teamService.can(task.teamId ?? '', user?.id ?? '', 'task:edit:own')) ||
        teamService.can(task.teamId ?? '', user?.id ?? '', 'task:progress'),
      role,
    }
  }

  const actions = useMemo<TaskActions>(
    () => ({
      onOpen: (task) => setDetailTaskId(task.id),
      onCreate: (status) => openCreate(status),
      onToggle: (task) => data.toggleComplete(task).then(() => undefined).catch(() => undefined),
      onEdit: (task) => {
        setDetailTaskId(null)
        setEditingTaskId(task.id)
        setFormOpen(true)
      },
      onArchive: (task) => setConfirm({ kind: 'archive', task }),
      onRestore: (task) => data.restoreTask(task).then(() => undefined).catch(() => undefined),
      onStatusChange: (task, status) => data.setStatus(task, status).then(() => undefined).catch(() => undefined),
      onDelete: (task) => setConfirm({ kind: 'delete', task }),
      onDuplicate: (task) => {
        setDetailTaskId(null)
        setDuplicateTaskId(task.id)
      },
      onProgress: (task, progress, note) =>
        data.setProgress(task, progress, note).then(() => undefined).catch(() => undefined),
      onComment: (task, body) => data.addComment(task, body).then(() => undefined).catch(() => undefined),
      onAssign: (task, memberIds) => data.setAssignees(task, memberIds).then(() => undefined).catch(() => undefined),
      onAddSubtask: (task, title, parentId) => data.addSubtask(task, title, parentId).then(() => undefined).catch(() => undefined),
      onToggleSubtask: (task, subtaskId) => data.toggleSubtask(task, subtaskId).then(() => undefined).catch(() => undefined),
      onDeleteSubtask: (task, subtaskId) => data.deleteSubtask(task, subtaskId).then(() => undefined).catch(() => undefined),
      onProgressMode: (task, mode: ProgressMode) => data.setProgressMode(task, mode).then(() => undefined).catch(() => undefined),
    }),
    [data],
  )

  function openCreate(statusOrEvent: TaskStatus | MouseEvent = 'todo') {
    setEditingTaskId(null)
    setCreateStatus(typeof statusOrEvent === 'string' ? statusOrEvent : 'todo')
    setFormOpen(true)
  }

  function closeForm() {
    setFormOpen(false)
    setEditingTaskId(null)
  }

  async function submitForm(draft: TaskDraft) {
    const current = editingTask
    try {
      if (current) {
        await data.updateTask(current, draft)
      } else {
        await data.createTask({
          ...draft,
          workspace: createWorkspace,
          teamId: createTeamId,
          assigneeIds: draft.assigneeIds ?? [],
        })
      }
      closeForm()
    } catch {
      // The hook has already recorded the user-facing error.
    }
  }

  async function confirmDuplicate(options: DuplicateOptions) {
    if (!duplicateTask) return
    try {
      await data.duplicateTask(duplicateTask, options)
      setDuplicateTaskId(null)
    } catch {
      // The hook has already recorded the user-facing error.
    }
  }

  function requestClearCompleted() {
    setConfirm({ kind: 'clear-completed' })
  }

  function requestMemberRemoval(userId: string) {
    setConfirm({ kind: 'remove-member', userId })
  }

  function requestLeaveTeam() {
    setConfirm({ kind: 'leave-team' })
  }

  function requestTeamDeletion() {
    setConfirm({ kind: 'delete-team' })
  }

  async function confirmAction() {
    if (!confirm) return
    const current = confirm.task ? data.tasks.find((task) => task.id === confirm.task?.id) : null

    try {
      if (confirm.kind === 'delete' && current) await data.deleteTask(current)
      if (confirm.kind === 'archive' && current) await data.archiveTask(current)
      if (confirm.kind === 'clear-completed') await data.clearCompleted()
      if (confirm.kind === 'remove-member' && confirm.userId) team.removeMember(confirm.userId)
      if (confirm.kind === 'leave-team') team.leaveTeam()
      if (confirm.kind === 'delete-team') team.deleteTeam()
      setDetailTaskId(null)
    } catch (actionError) {
      if (confirm.kind !== 'delete' && confirm.kind !== 'archive' && confirm.kind !== 'clear-completed') {
        data.clearMutationError()
        team.setError(actionError instanceof Error ? actionError.message : 'That action could not be completed.')
      }
    } finally {
      setConfirm(null)
    }
  }

  return {
    ...data,
    formOpen,
    createStatus,
    editingTask,
    detailTask,
    duplicateTask,
    confirm,
    actions,
    permissionsFor,
    members: createWorkspace === 'team' ? team.members : [],
    isTeam: createWorkspace === 'team',
    team,
    openCreate,
    closeForm,
    submitForm,
    closeDetail: () => setDetailTaskId(null),
    cancelDuplicate: () => setDuplicateTaskId(null),
    confirmDuplicate,
    requestClearCompleted,
    requestMemberRemoval,
    requestLeaveTeam,
    requestTeamDeletion,
    confirmAction,
    cancelConfirm: () => setConfirm(null),
  }
}
