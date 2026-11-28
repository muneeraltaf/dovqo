import { useState } from 'react'
import { format } from 'date-fns'
import { LayoutGrid, List, Plus } from 'lucide-react'
import { useAuth } from '../../app/providers/AuthProvider'
import { useTeam } from '../../app/providers/TeamProvider'
import { PageHeader } from '../layout/PageHeader'
import { TaskList } from '../tasks/TaskList'
import { TaskManagerDialogs } from '../tasks/TaskManagerDialogs'
import { Button } from '../ui/Button'
import { useTaskManager } from '../../hooks/useTaskManager'
import { applyTeamFilters, emptyTeamFilters, type TeamFilterState } from '../../lib/teamFilters'
import { sortTasks } from '../../lib/taskFilters'
import { TeamFilters } from './TeamFilters'
import { TeamKanbanBoard } from './TeamKanbanBoard'

export type TeamTasksMode = 'all' | 'assigned' | 'created'
type TeamTaskLayout = 'list' | 'board'

const LAYOUT_STORAGE_KEY = 'taskflow.team-layout.v1'

function readInitialLayout(): TeamTaskLayout {
  try {
    return window.localStorage.getItem(LAYOUT_STORAGE_KEY) === 'board' ? 'board' : 'list'
  } catch {
    return 'list'
  }
}

export function TeamTasksView({
  title,
  description,
  mode = 'all',
}: {
  title: string
  description: string
  mode?: TeamTasksMode
}) {
  const { user } = useAuth()
  const team = useTeam()
  const manager = useTaskManager({ workspace: 'team', teamId: team.currentTeamId ?? undefined })
  const [filters, setFilters] = useState<TeamFilterState>(emptyTeamFilters)
  const [layout, setLayout] = useState<TeamTaskLayout>(readInitialLayout)

  const teamTasks = manager.tasks.filter(
    (task) => task.workspace === 'team' && task.teamId === team.currentTeamId,
  )
  const scoped = teamTasks.filter((task) => {
    if (mode === 'assigned') return task.assigneeIds.includes(user?.id ?? '')
    if (mode === 'created') return task.createdBy === user?.id
    return true
  })
  const visible = sortTasks(applyTeamFilters(scoped, filters))

  function changeLayout(next: TeamTaskLayout) {
    setLayout(next)
    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, next)
    } catch {
      // The view still works when storage is unavailable.
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={`${team.currentTeam?.name ?? 'Team'} · ${format(new Date(), 'EEEE, MMMM d')}`}
        title={title}
        description={description}
        actions={
          <>
            <div className="view-toggle" role="group" aria-label="Team task view">
              <button
                type="button"
                aria-pressed={layout === 'list'}
                onClick={() => changeLayout('list')}
              >
                <List size={15} /> List
              </button>
              <button
                type="button"
                aria-pressed={layout === 'board'}
                onClick={() => changeLayout('board')}
              >
                <LayoutGrid size={15} /> Board
              </button>
            </div>
            <Button variant="primary" onClick={manager.openCreate}>
              <Plus size={16} /> New team task
            </Button>
          </>
        }
      />

      <TeamFilters
        filters={filters}
        onChange={setFilters}
        members={team.members}
        taskCount={scoped.length}
        resultCount={visible.length}
      />

      <section className="content-card">
        {layout === 'board' && !manager.loading && !manager.error && visible.length > 0 ? (
          <TeamKanbanBoard
            tasks={visible}
            actions={manager.actions}
            members={team.members}
            canCreate={team.can('task:create')}
            permissionsFor={manager.permissionsFor}
          />
        ) : (
          <TaskList
            tasks={visible}
            loading={manager.loading}
            error={manager.error}
            onRetry={manager.retry}
            actions={manager.actions}
            emptyTitle={mode === 'assigned' ? 'Nothing assigned to you' : mode === 'created' ? 'No tasks created by you' : 'No team tasks yet'}
            emptyDescription="Create a task, adjust the filters, or ask a teammate to assign you work."
          />
        )}
      </section>

      <TaskManagerDialogs manager={manager} />
    </div>
  )
}
