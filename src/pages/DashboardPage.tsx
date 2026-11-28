import { format } from 'date-fns'
import { ArrowRight, CalendarClock, Plus, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/layout/PageHeader'
import { TaskList } from '../components/tasks/TaskList'
import { TaskManagerDialogs } from '../components/tasks/TaskManagerDialogs'
import { Button } from '../components/ui/Button'
import { ProgressBar } from '../components/ui/ProgressBar'
import { useTaskManager } from '../hooks/useTaskManager'
import { formatTaskDate } from '../lib/dates'
import { getTaskStats, getUpcomingTasks, isPending, sortTasks } from '../lib/taskFilters'

export function DashboardPage() {
  const manager = useTaskManager()
  const personalTasks = manager.tasks.filter((task) => task.workspace === 'personal')
  const stats = getTaskStats(personalTasks)
  const upcoming = sortTasks(personalTasks.filter(isPending)).slice(0, 5)
  const deadlines = getUpcomingTasks(personalTasks, 7).slice(0, 5)

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={format(new Date(), 'EEEE, MMMM d')}
        title="Good to see you."
        description="Here's a quick view of where things stand."
        actions={
          <Button variant="primary" onClick={manager.openCreate}>
            <Plus size={16} /> New task
          </Button>
        }
      />

      <div className="stat-grid stat-grid--dashboard">
        <StatCard label="Total" value={stats.total} hint="Active tasks" />
        <StatCard label="Pending" value={stats.pending} hint="Still to do" />
        <StatCard label="Overdue" value={stats.overdue} hint="Needs attention" tone="urgent" />
        <StatCard label="Completed" value={stats.completed} hint="Nice work" tone="success" />
        <StatCard label="Due today" value={stats.dueToday} hint="On today's list" />
        <StatCard label="Completion" value={`${stats.completionRate}%`} hint={`${stats.averageProgress}% avg progress`} />
      </div>

      <div className="dashboard-grid">
        <section className="content-card">
          <div className="card-heading">
            <div>
              <h2>Up next</h2>
              <p>Your highest priority pending tasks.</p>
            </div>
            <Link to="/my-tasks/all" className="text-link">
              View all <ArrowRight size={15} />
            </Link>
          </div>
          <TaskList
            tasks={upcoming}
            loading={manager.loading}
            error={manager.error}
            onRetry={manager.retry}
            actions={manager.actions}
            emptyTitle="Nothing pending"
            emptyDescription="Create a task or enjoy the clear schedule."
          />
        </section>

        <aside className="dashboard-side">
          <section className="content-card focus-card">
            <div className="focus-icon"><Target size={20} /></div>
            <h2>Focus for today</h2>
            <p>
              {stats.overdue > 0
                ? `${stats.overdue} overdue ${stats.overdue === 1 ? 'task needs' : 'tasks need'} your attention.`
                : stats.dueToday > 0
                  ? `${stats.dueToday} ${stats.dueToday === 1 ? 'task is' : 'tasks are'} due today.`
                  : stats.pending > 0
                    ? `${stats.pending} ${stats.pending === 1 ? 'task is' : 'tasks are'} ready to go.`
                    : 'Your list is clear. Add something new when you are ready.'}
            </p>
            <div className="focus-progress">
              <div className="detail-row-title"><span>Overall progress</span><strong>{stats.completionRate}%</strong></div>
              <ProgressBar value={stats.completionRate} />
            </div>
          </section>

          <section className="content-card deadline-card">
            <div className="card-heading">
              <div>
                <h2>Upcoming deadlines</h2>
                <p>Next 7 days</p>
              </div>
              <CalendarClock size={18} className="deadline-icon" />
            </div>
            {deadlines.length === 0 ? (
              <p className="deadline-empty">No deadlines in the next 7 days.</p>
            ) : (
              <ul className="deadline-list">
                {deadlines.map((task) => (
                  <li key={task.id}>
                    <button type="button" onClick={() => manager.actions.onOpen(task)}>{task.title}</button>
                    <span>{formatTaskDate(task.endAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="content-card next-steps">
            <h2>Quick links</h2>
            <Link to="/my-tasks/pending"><ArrowRight size={15} /> Pending tasks</Link>
            <Link to="/my-tasks/overdue"><ArrowRight size={15} /> Overdue tasks</Link>
            <Link to="/my-tasks/archived"><ArrowRight size={15} /> Archived tasks</Link>
          </section>
        </aside>
      </div>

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
  value: number | string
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
