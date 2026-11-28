import { Filter } from 'lucide-react'
import { applyTeamFilters, emptyTeamFilters, type TeamFilterState } from '../../lib/teamFilters'
import type { Task } from '../../types/task'
import type { TeamMember } from '../../types/team'
import { Select } from '../ui/Select'

export function TeamFilters({
  filters,
  onChange,
  members,
  taskCount,
  resultCount,
}: {
  filters: TeamFilterState
  onChange: (filters: TeamFilterState) => void
  members: TeamMember[]
  taskCount: number
  resultCount: number
}) {
  function set<K extends keyof TeamFilterState>(key: K, value: string) {
    onChange({ ...filters, [key]: value })
  }

  const active = Object.values(filters).some(Boolean)
  return (
    <div className="team-filters">
      <div className="filters-head">
        <span><Filter size={15} /> Filters</span>
        <small>{active ? `${resultCount} of ${taskCount} tasks` : `${taskCount} tasks`}</small>
        {active && <button type="button" onClick={() => onChange(emptyTeamFilters)}>Clear</button>}
      </div>
      <div className="filters-grid">
        <Select value={filters.memberId} onChange={(event) => set('memberId', event.target.value)} aria-label="Filter by member">
          <option value="">All members</option>
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>{member.name}</option>
          ))}
        </Select>
        <Select value={filters.priority} onChange={(event) => set('priority', event.target.value)} aria-label="Filter by priority">
          <option value="">All priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </Select>
        <Select value={filters.status} onChange={(event) => set('status', event.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="todo">To do</option>
          <option value="in_progress">In progress</option>
          <option value="blocked">Blocked</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </Select>
        <Select value={filters.deadline} onChange={(event) => set('deadline', event.target.value)} aria-label="Filter by deadline">
          <option value="">Any deadline</option>
          <option value="overdue">Overdue</option>
          <option value="today">Due today</option>
          <option value="week">Next 7 days</option>
          <option value="none">No deadline</option>
        </Select>
        <Select value={filters.creatorId} onChange={(event) => set('creatorId', event.target.value)} aria-label="Filter by creator">
          <option value="">All creators</option>
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>{member.name}</option>
          ))}
        </Select>
      </div>
    </div>
  )
}

export function filterTasks(tasks: Task[], filters: TeamFilterState): Task[] {
  return applyTeamFilters(tasks, filters)
}
