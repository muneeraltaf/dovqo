import { Inbox } from 'lucide-react'
import type { Task, TaskActions } from '../../types/task'
import { EmptyState } from '../ui/EmptyState'
import { ErrorState } from '../ui/ErrorState'
import { TaskListSkeleton } from '../ui/Skeleton'
import { TaskCard } from './TaskCard'

interface TaskListProps {
  tasks: Task[]
  loading: boolean
  error: string | null
  onRetry: () => void
  actions: TaskActions
  emptyTitle: string
  emptyDescription: string
}

export function TaskList({
  tasks,
  loading,
  error,
  onRetry,
  actions,
  emptyTitle,
  emptyDescription,
}: TaskListProps) {
  if (loading) return <TaskListSkeleton />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (tasks.length === 0) {
    return <EmptyState icon={<Inbox size={22} />} title={emptyTitle} description={emptyDescription} />
  }

  return (
    <div className="task-list">
      {tasks.map((task) => (
        <TaskCard key={task.id} task={task} actions={actions} />
      ))}
    </div>
  )
}
