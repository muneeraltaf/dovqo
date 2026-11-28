import { useState, type DragEvent } from 'react'
import { CalendarDays, GripVertical, Inbox, ListChecks, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { formatTaskDate } from '../../lib/dates'
import { TASK_STATUSES, TASK_STATUS_LABELS } from '../../lib/taskLabels'
import { isOverdue } from '../../lib/taskFilters'
import { getSubtaskStats } from '../../lib/subtasks'
import type { Task, TaskActions, TaskStatus } from '../../types/task'
import type { TeamMember } from '../../types/team'
import { Button } from '../ui/Button'
import { PriorityBadge } from '../tasks/PriorityBadge'
import { EmptyState } from '../ui/EmptyState'
import { ProgressBar } from '../ui/ProgressBar'

interface TeamKanbanBoardProps {
  tasks: Task[]
  actions: TaskActions
  members: TeamMember[]
  canCreate: boolean
  permissionsFor: (task: Task) => { edit: boolean; archive: boolean; remove: boolean }
}

export function TeamKanbanBoard({
  tasks,
  actions,
  members,
  canCreate,
  permissionsFor,
}: TeamKanbanBoardProps) {
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<TaskStatus | null>(null)

  const draggingTask = tasks.find((task) => task.id === draggingTaskId)
  const canDrop = Boolean(
    draggingTask &&
      actions.onStatusChange &&
      (permissionsFor(draggingTask).edit || permissionsFor(draggingTask).archive),
  )

  function clearDrag() {
    setDraggingTaskId(null)
    setDropTarget(null)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, status: TaskStatus) {
    event.preventDefault()
    const id = event.dataTransfer.getData('text/plain') || draggingTaskId
    const task = tasks.find((item) => item.id === id)

    if (task && task.status !== status && canDrop) {
      actions.onStatusChange?.(task, status)
    }
    clearDrag()
  }

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={<Inbox size={22} />}
        title="No team tasks yet"
        description="Create a task to start filling the board."
        action={
          canCreate && actions.onCreate ? (
            <Button variant="primary" onClick={() => actions.onCreate?.('todo')}>Create task</Button>
          ) : undefined
        }
      />
    )
  }

  return (
    <div className="kanban-board" role="region" aria-label="Team task board">
      {TASK_STATUSES.map((status) => {
        const columnTasks = tasks.filter((task) => task.status === status)
        return (
          <section className="kanban-column" key={status} aria-labelledby={`kanban-${status}`}>
            <header className="kanban-column-head">
              <h3 id={`kanban-${status}`}>{TASK_STATUS_LABELS[status]}</h3>
              <div className="kanban-column-tools">
                <span className="kanban-count">{columnTasks.length}</span>
                {canCreate && actions.onCreate && (
                  <button
                    className="kanban-add"
                    type="button"
                    onClick={() => actions.onCreate?.(status)}
                    aria-label={`Add task to ${TASK_STATUS_LABELS[status]}`}
                  >
                    <Plus size={15} />
                  </button>
                )}
              </div>
            </header>
            <div
              className="kanban-column-body"
              data-drop-target={dropTarget === status}
              onDragOver={(event) => {
                if (!canDrop) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropTarget(status)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDropTarget(null)
                }
              }}
              onDrop={(event) => handleDrop(event, status)}
            >
              {columnTasks.length === 0 ? (
                <p className="kanban-empty">Drop a task here</p>
              ) : (
                columnTasks.map((task) => {
                  const permissions = permissionsFor(task)
                  const canMove = Boolean(actions.onStatusChange) && (permissions.edit || permissions.archive)
                  return (
                    <KanbanCard
                      key={task.id}
                      task={task}
                      actions={actions}
                      members={members}
                      canMove={canMove}
                      canEdit={Boolean(actions.onEdit) && permissions.edit}
                      canDelete={Boolean(actions.onDelete) && permissions.remove}
                      dragging={draggingTaskId === task.id}
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/plain', task.id)
                        event.dataTransfer.effectAllowed = 'move'
                        setDraggingTaskId(task.id)
                      }}
                      onDragEnd={clearDrag}
                    />
                  )
                })
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function KanbanCard({
  task,
  actions,
  members,
  canMove,
  canEdit,
  canDelete,
  dragging,
  onDragStart,
  onDragEnd,
}: {
  task: Task
  actions: TaskActions
  members: TeamMember[]
  canMove: boolean
  canEdit: boolean
  canDelete: boolean
  dragging: boolean
  onDragStart: (event: DragEvent<HTMLElement>) => void
  onDragEnd: () => void
}) {
  const subtasks = getSubtaskStats(task.subtasks)
  const overdue = isOverdue(task)
  const assignees = task.assigneeIds
    .map((id) => members.find((member) => member.userId === id)?.name)
    .filter((name): name is string => Boolean(name))

  return (
    <article
      className="kanban-card"
      draggable={canMove}
      data-dragging={dragging}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <div className="kanban-card-top">
        <PriorityBadge priority={task.priority} />
        <div className="kanban-card-tools">
          {overdue && <span className="kanban-overdue">Overdue</span>}
          {canMove && <GripVertical size={14} className="kanban-drag-handle" aria-hidden="true" />}
          {canEdit && (
            <button
              className="kanban-card-icon"
              type="button"
              draggable={false}
              onClick={() => actions.onEdit(task)}
              aria-label={`Edit ${task.title}`}
            >
              <Pencil size={13} />
            </button>
          )}
          {canDelete && (
            <button
              className="kanban-card-icon kanban-card-icon--danger"
              type="button"
              draggable={false}
              onClick={() => actions.onDelete(task)}
              aria-label={`Delete ${task.title}`}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      <button className="kanban-card-title" type="button" draggable={false} onClick={() => actions.onOpen(task)}>
        {task.title}
      </button>

      {task.description && <p className="kanban-card-desc">{task.description}</p>}

      <div className="kanban-card-meta">
        {task.endAt && (
          <span className={overdue ? 'is-overdue' : undefined}>
            <CalendarDays size={13} /> {formatTaskDate(task.endAt)}
          </span>
        )}
        {subtasks.total > 0 && (
          <span>
            <ListChecks size={13} /> {subtasks.completed}/{subtasks.total}
          </span>
        )}
        {assignees.length > 0 && (
          <span title={assignees.join(', ')}>
            <UserRound size={13} /> {assignees.length > 1 ? `${assignees.length} assignees` : assignees[0]}
          </span>
        )}
      </div>

      <ProgressBar value={task.progress} />

      <div className="kanban-card-foot">
        <select
          className="kanban-status-select"
          value={task.status}
          disabled={!canMove}
          draggable={false}
          onChange={(event) => actions.onStatusChange?.(task, event.target.value as TaskStatus)}
          aria-label={`Move ${task.title} to a status`}
        >
          {TASK_STATUSES.map((status) => (
            <option key={status} value={status}>
              {TASK_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <span className="kanban-progress-label">{task.progress}%</span>
      </div>
    </article>
  )
}
