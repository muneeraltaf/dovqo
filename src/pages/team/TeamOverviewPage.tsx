import { useState } from 'react'
import { format } from 'date-fns'
import { ArrowRight, CalendarClock, Plus, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTeam } from '../../app/providers/TeamProvider'
import { PageHeader } from '../../components/layout/PageHeader'
import { TaskManagerDialogs } from '../../components/tasks/TaskManagerDialogs'
import { TeamFilters } from '../../components/team/TeamFilters'
import { TeamGate } from '../../components/team/TeamGate'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { useTaskManager } from '../../hooks/useTaskManager'
import { formatTaskDate, formatTimestamp } from '../../lib/dates'
import { sortTasks } from '../../lib/taskFilters'
import {
  applyTeamFilters,
  emptyTeamFilters,
  getMemberWorkload,
  getRecentActivity,
  getTeamStats,
  type TeamFilterState,
} from '../../lib/teamFilters'

export function TeamOverviewPage() {
  return (
    <TeamGate>
      <TeamOverviewContent />
    </TeamGate>
  )
}

function TeamOverviewContent() {
  const team = useTeam()
  const manager = useTaskManager({ workspace: 'team', teamId: team.currentTeamId ?? undefined })
  const [filters, setFilters] = useState<TeamFilterState>(emptyTeamFilters)

  const all = manager.tasks.filter((task) => task.workspace === 'team' && task.teamId === team.currentTeamId && !task.deletedAt)
  const visible = sortTasks(applyTeamFilters(all, filters))
  const stats = getTeamStats(all)
  const workload = getMemberWorkload(all, team.members.map((member) => member.userId))
  const deadlines = sortTasks(
    all.filter((task) => task.status !== 'completed' && task.status !== 'archived' && task.endAt),
  ).slice(0, 5)
  const activity = getRecentActivity(all)

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={`${team.currentTeam?.name ?? 'Team'} · ${format(new Date(), 'EEEE, MMMM d')}`}
        title="Team Overview"
        description="A shared view of your team's work and momentum."
        actions={
          <Button variant="primary" onClick={manager.openCreate}>
            <Plus size={16} /> New team task
          </Button>
        }
      />

      <div className="stat-grid stat-grid--dashboard">
        <StatCard label="Total" value={stats.total} hint="Active tasks" />
        <StatCard label="Pending" value={stats.pending} hint="Still to do" />
        <StatCard label="In progress" value={stats.inProgress} hint="Started work" tone="info" />
        <StatCard label="Overdue" value={stats.overdue} hint="Needs attention" tone="urgent" />
        <StatCard label="Completed" value={stats.completed} hint="Nice work" tone="success" />
        <StatCard label="Overall progress" value={`${stats.progress}%`} hint="Average across tasks" />
      </div>

      <TeamFilters
        filters={filters}
        onChange={setFilters}
        members={team.members}
        taskCount={all.length}
        resultCount={visible.length}
      />

      <div className="dashboard-grid">
        <section className="content-card">
          <div className="card-heading">
            <div>
              <h2>Filtered tasks</h2>
              <p>{visible.length} matching tasks in this workspace.</p>
            </div>
            <Link to="/team/tasks" className="text-link">Open all tasks <ArrowRight size={15} /></Link>
          </div>
          <div className="team-task-digest">
            {visible.slice(0, 8).map((task) => (
              <button key={task.id} type="button" onClick={() => manager.actions.onOpen(task)}>
                <span>{task.title}</span>
                <small>{task.status.replace('_', ' ')} · {task.progress}%</small>
              </button>
            ))}
            {visible.length === 0 && <p className="deadline-empty">No tasks match these filters.</p>}
          </div>
        </section>

        <aside className="dashboard-side">
          <section className="content-card focus-card">
            <div className="focus-icon"><Target size={20} /></div>
            <h2>Team progress</h2>
            <p>
              {stats.total === 0
                ? 'Create your first team task to start tracking progress.'
                : `${stats.completed} of ${stats.total} active tasks are complete.`}
            </p>
            <div className="focus-progress">
              <div className="detail-row-title"><span>Completion</span><strong>{stats.progress}%</strong></div>
              <ProgressBar value={stats.progress} />
            </div>
          </section>

          <section className="content-card">
            <div className="card-heading"><div><h2>Workload</h2><p>Open tasks by member</p></div></div>
            <ul className="workload-list">
              {team.members.map((member) => (
                <li key={member.userId}>
                  <Avatar name={member.name} size="sm" />
                  <span>{member.name}<small>{member.role}</small></span>
                  <strong>{workload[member.userId] ?? 0}</strong>
                </li>
              ))}
            </ul>
          </section>

          <section className="content-card deadline-card">
            <div className="card-heading">
              <div><h2>Upcoming deadlines</h2><p>Next tasks due</p></div>
              <CalendarClock size={18} className="deadline-icon" />
            </div>
            {deadlines.length === 0 ? (
              <p className="deadline-empty">No upcoming deadlines.</p>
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

          <section className="content-card">
            <div className="card-heading"><div><h2>Recent activity</h2><p>Latest team events</p></div></div>
            {activity.length === 0 ? (
              <p className="deadline-empty">No activity yet.</p>
            ) : (
              <ul className="activity-list team-activity">
                {activity.map((item, index) => (
                  <li key={`${item.taskId}-${item.createdAt}-${index}`}>
                    <span className="activity-dot" aria-hidden="true" />
                    <div>
                      <div className="entry-head">
                        <strong>{item.actorName}</strong>
                        <span>{formatTimestamp(item.createdAt)}</span>
                      </div>
                      <p>{item.message}</p>
                      <small>{item.taskTitle}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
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
  tone?: 'neutral' | 'urgent' | 'success' | 'info'
}) {
  return (
    <div className={`stat-card stat-card--${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </div>
  )
}
