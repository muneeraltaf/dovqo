import type { ProgressMode, Subtask } from '../types/task'

export interface SubtaskStats {
  total: number
  completed: number
  progress: number
}

/**
 * Progress for a nested subtask tree is the average of its leaf nodes.
 * A leaf uses its own progress, with `completed` treated as 100%.
 */
export function subtaskProgress(subtasks: Subtask[], parentId?: string): number {
  const children = subtasks.filter((item) => item.parentId === parentId)
  if (children.length === 0) return 0

  const values = children.map((child) => {
    const nested = subtasks.filter((item) => item.parentId === child.id)
    if (nested.length === 0) return child.completed ? 100 : child.progress
    return subtaskProgress(subtasks, child.id)
  })
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}

export function getSubtaskStats(subtasks: Subtask[]): SubtaskStats {
  return {
    total: subtasks.length,
    completed: subtasks.filter((item) => item.completed || item.progress === 100).length,
    progress: subtasks.length === 0 ? 0 : subtaskProgress(subtasks),
  }
}

export function descendantIds(subtasks: Subtask[], rootId: string): string[] {
  const ids: string[] = []
  const collect = (parentId: string) => {
    subtasks
      .filter((item) => item.parentId === parentId)
      .forEach((child) => {
        ids.push(child.id)
        collect(child.id)
      })
  }
  collect(rootId)
  return ids
}

export function effectiveProgress(task: { progress: number; progressMode: ProgressMode; subtasks: Subtask[] }): number {
  return task.progressMode === 'calculated' ? getSubtaskStats(task.subtasks).progress : task.progress
}
