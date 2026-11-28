import {
  Archive,
  CalendarDays,
  Check,
  Copy,
  ListChecks,
  MessageSquare,
  Pencil,
  RotateCcw,
  Trash2,
  UserRound,
} from 'lucide-react'
import { formatTaskDate } from '../../lib/dates'
import { isOverdue } from '../../lib/taskFilters'
import { getSubtaskStats } from '../../lib/subtasks'
import type { Task, TaskActions } from '../../types/task'
import { PriorityBadge } from './PriorityBadge'
import { StatusBadge } from './StatusBadge'
import { ProgressBar } from '../ui/ProgressBar'

export function TaskCard({ task, actions }: { task: Task; actions: TaskActions }) {
  const done = task.status === 'completed'
  const archived = task.status === 'archived'
  const overdue = isOverdue(task)
  const subtasks = getSubtaskStats(task.subtasks)

  return (
    <article className={`task-card ${done ? 'task-card--done' : ''} ${archived ? 'task-card--archived' : ''}`}>
      <button
        className={`task-check ${done ? 'task-check--done' : ''}`}
        type="button"
        disabled={archived}
        onClick={() => actions.onToggle(task)}
        aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
      >
        {done && <Check size={15} strokeWidth={3} />}
      </button>

      <div className="task-card-body">
        <button className="task-card-title" type="button" onClick={() => actions.onOpen(task)}>
          {task.title}
        </button>
        {task.description && <p className="task-card-description">{task.description}</p>}

        <div className="task-card-badges">
          <PriorityBadge priority={task.priority} />
          <StatusBadge status={task.status} overdue={overdue} />
          <span className={`task-due ${overdue ? 'task-due--overdue' : ''}`}>
            <CalendarDays size={13} />
            {formatTaskDate(task.endAt)}
          </span>
        </div>

        <div className="task-card-progress">
          <ProgressBar value={task.progress} />
          <span>{task.progress}%</span>
        </div>
      </div>

      <div className="task-card-meta">
        {task.comments.length > 0 && (
          <span title={`${task.comments.length} comments`}>
            <MessageSquare size={13} /> {task.comments.length}
          </span>
        )}
        {task.subtasks.length > 0 && (
          <span title={`${subtasks.completed}/${subtasks.total} subtasks complete`}>
            <ListChecks size={13} /> {subtasks.completed}/{subtasks.total}
          </span>
        )}
        {task.assigneeIds.length > 0 && (
          <span title={`${task.assigneeIds.length} assignee${task.assigneeIds.length === 1 ? '' : 's'}`}>
            <UserRound size={13} /> {task.assigneeIds.length}
          </span>
        )}
        {task.workspace === 'team' && <span className="source-tag">Team</span>}
      </div>

      <div className="task-card-actions">
        <button type="button" onClick={() => actions.onEdit(task)} aria-label={`Edit ${task.title}`} title="Edit">
          <Pencil size={15} />
        </button>
        <button type="button" onClick={() => void actions.onDuplicate(task)} aria-label={`Duplicate ${task.title}`} title="Duplicate">
          <Copy size={15} />
        </button>
        {archived ? (
          <button type="button" onClick={() => actions.onRestore(task)} aria-label={`Restore ${task.title}`} title="Restore">
            <RotateCcw size={15} />
          </button>
        ) : (
          <button type="button" onClick={() => actions.onArchive(task)} aria-label={`Archive ${task.title}`} title="Archive">
            <Archive size={15} />
          </button>
        )}
        <button
          type="button"
          className="danger-icon"
          onClick={() => actions.onDelete(task)}
          aria-label={`Delete ${task.title}`}
          title="Delete"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </article>
  )
}
