import type { Task } from '../../types/task'

export interface TaskStorage {
  list(): Promise<Task[]>
  save(task: Task): Promise<Task>
  remove(id: string): Promise<void>
  subscribe(listener: (tasks: Task[]) => void): () => void
}
