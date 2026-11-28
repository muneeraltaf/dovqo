import { format } from 'date-fns'
import { Plus } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { TaskList } from '../../components/tasks/TaskList'
import { TaskManagerDialogs } from '../../components/tasks/TaskManagerDialogs'
import { Button } from '../../components/ui/Button'
import { useTaskManager } from '../../hooks/useTaskManager'
import { getTaskStats, matchesTaskView, sortTasks } from '../../lib/taskFilters'
import type { TaskView } from '../../types/task'

interface MyTasksViewProps {
  view: TaskView
  title: string
  description: string
  emptyTitle: string
  emptyDescription: string
}

export function MyTasksView({
  view,
  title,
  description,
  emptyTitle,
  emptyDescription,
}: MyTasksViewProps) {
  const manager = useTaskManager()
  const stats = getTaskStats(manager.tasks.filter((task) => task.workspace === 'personal'))
  const visibleTasks = sortTasks(
    manager.tasks.filter((task) => task.workspace === 'personal' && matchesTaskView(task, view)),
  )

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={`My Tasks · ${format(new Date(), 'EEEE, MMMM d')}`}
        title={title}
        description={description}
        actions={
          <>
            {view === 'completed' && stats.completed > 0 && (
              <Button onClick={manager.requestClearCompleted}>Archive all</Button>
            )}
            <Button variant="primary" onClick={manager.openCreate}>
              <Plus size={16} /> New task
            </Button>
          </>
        }
      />

      {view === 'all' && (
        <div className="stat-grid">
          <StatCard label="Total" value={stats.total} hint="Active tasks" />
          <StatCard label="Pending" value={stats.pending} hint="Still to do" />
          <StatCard label="Overdue" value={stats.overdue} hint="Needs attention" tone="urgent" />
          <StatCard label="Completed" value={stats.completed} hint={`${stats.completionRate}% complete`} tone="success" />
        </div>
      )}

      <section className="content-card">
        <TaskList
          tasks={visibleTasks}
          loading={manager.loading}
          error={manager.error}
          onRetry={manager.retry}
          actions={manager.actions}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
        />
      </section>

      <TaskManagerDialogs manager={manager} />
    </div>
  )
}

function StatCard({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: number
  hint: string
  tone?: 'neutral' | 'urgent' | 'success'
}) {
  return (
    <div className={`stat-card stat-card--${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </div>
  )
}
