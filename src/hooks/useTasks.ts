import { useCallback, useEffect, useState } from 'react'
import { taskService } from '../services/taskService'
import type { DuplicateOptions, ProgressMode, Task, TaskDraft } from '../types/task'

export function useTasks(userId?: string | null) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const [mutating, setMutating] = useState(false)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setTasks(await taskService.list())
      setError(null)
    } catch (loadError) {
      setTasks([])
      setError(loadError instanceof Error ? loadError.message : 'We could not load your tasks.')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void load()
    return taskService.subscribe(() => {
      void load()
    })
  }, [load])

  const run = useCallback(async <T,>(operation: () => Promise<T>): Promise<T> => {
    try {
      setMutating(true)
      setMutationError(null)
      return await operation()
    } catch (operationError) {
      setMutationError(
        operationError instanceof Error ? operationError.message : 'We could not save your changes.',
      )
      throw operationError
    } finally {
      setMutating(false)
    }
  }, [])

  const createTask = useCallback((draft: TaskDraft) => run(() => taskService.create(draft)), [run])
  const updateTask = useCallback(
    (task: Task, draft: TaskDraft) => run(() => taskService.edit(task, draft)),
    [run],
  )
  const setProgress = useCallback(
    (task: Task, progress: number, note?: string) => run(() => taskService.setProgress(task, progress, note)),
    [run],
  )
  const addComment = useCallback(
    (task: Task, body: string) => run(() => taskService.addComment(task, body)),
    [run],
  )
  const toggleComplete = useCallback((task: Task) => run(() => taskService.toggleComplete(task)), [run])
  const archiveTask = useCallback((task: Task) => run(() => taskService.archive(task)), [run])
  const restoreTask = useCallback((task: Task) => run(() => taskService.restore(task)), [run])
  const setStatus = useCallback(
    (task: Task, status: Task['status']) => run(() => taskService.setStatus(task, status)),
    [run],
  )
  const duplicateTask = useCallback(
    (task: Task, options?: DuplicateOptions) => run(() => taskService.duplicate(task, options)),
    [run],
  )
  const deleteTask = useCallback((task: Task) => run(() => taskService.remove(task)), [run])
  const clearCompleted = useCallback(() => run(() => taskService.clearCompleted(tasks)), [run, tasks])
  const setAssignees = useCallback(
    (task: Task, memberIds: string[]) => run(() => taskService.setAssignees(task, memberIds)),
    [run],
  )
  const addSubtask = useCallback(
    (task: Task, title: string, parentId?: string) => run(() => taskService.addSubtask(task, title, parentId)),
    [run],
  )
  const setSubtaskProgress = useCallback(
    (task: Task, subtaskId: string, progress: number) =>
      run(() => taskService.setSubtaskProgress(task, subtaskId, progress)),
    [run],
  )
  const toggleSubtask = useCallback(
    (task: Task, subtaskId: string) => run(() => taskService.toggleSubtask(task, subtaskId)),
    [run],
  )
  const deleteSubtask = useCallback(
    (task: Task, subtaskId: string) => run(() => taskService.deleteSubtask(task, subtaskId)),
    [run],
  )
  const setProgressMode = useCallback(
    (task: Task, mode: ProgressMode) => run(() => taskService.setProgressMode(task, mode)),
    [run],
  )

  return {
    tasks,
    loading,
    error,
    mutationError,
    mutating,
    retry: load,
    clearMutationError: () => setMutationError(null),
    createTask,
    updateTask,
    setProgress,
    addComment,
    toggleComplete,
    archiveTask,
    restoreTask,
    setStatus,
    duplicateTask,
    deleteTask,
    clearCompleted,
    setAssignees,
    addSubtask,
    setSubtaskProgress,
    toggleSubtask,
    deleteSubtask,
    setProgressMode,
  }
}
