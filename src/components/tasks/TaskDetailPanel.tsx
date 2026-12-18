import { useEffect, useState, type FormEvent } from 'react'
import {
  Archive,
  CalendarDays,
  Check,
  Clock3,
  Copy,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserRound,
} from 'lucide-react'
import { formatTaskDate, formatTimestamp } from '../../lib/dates'
import { useIntelligentMode } from '../../app/providers/IntelligentModeProvider'
import { isOverdue } from '../../lib/taskFilters'
import { getSubtaskStats } from '../../lib/subtasks'
import type { ProgressMode, Subtask, Task, TaskActions } from '../../types/task'
import type { TeamMember } from '../../types/team'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { ProgressBar } from '../ui/ProgressBar'
import { Select } from '../ui/Select'
import { Textarea } from '../ui/Textarea'
import { Avatar } from '../ui/Avatar'
import { PriorityBadge } from './PriorityBadge'
import { StatusBadge } from './StatusBadge'
import { IntelligentSuggestion } from './IntelligentSuggestion'

export interface TaskPermissions {
  edit: boolean
  assign: boolean
  archive: boolean
  remove: boolean
  subtask: boolean
}

const fullPermissions: TaskPermissions = { edit: true, assign: true, archive: true, remove: true, subtask: true }

export function TaskDetailPanel({
  task,
  actions,
  onClose,
  members = [],
  permissions,
}: {
  task: Task | null
  actions: TaskActions
  onClose: () => void
  members?: TeamMember[]
  permissions?: TaskPermissions
}) {
  const perms = permissions ?? fullPermissions
  const { enabled: intelligentMode } = useIntelligentMode()
  const [progressValue, setProgressValue] = useState(0)
  const [progressNote, setProgressNote] = useState('')
  const [comment, setComment] = useState('')
  const [commentError, setCommentError] = useState('')
  const [subtaskTitle, setSubtaskTitle] = useState('')
  const [subtaskParent, setSubtaskParent] = useState('')
  const [subtaskError, setSubtaskError] = useState('')
  const [assigneeIds, setAssigneeIds] = useState<string[]>([])
  const [savingProgress, setSavingProgress] = useState(false)
  const [savingComment, setSavingComment] = useState(false)
  const [savingSubtask, setSavingSubtask] = useState(false)
  const [savingAssignment, setSavingAssignment] = useState(false)

  useEffect(() => {
    setProgressValue(task?.progress ?? 0)
    setProgressNote('')
    setComment('')
    setCommentError('')
    setSubtaskTitle('')
    setSubtaskParent('')
    setSubtaskError('')
    setAssigneeIds(task?.assigneeIds ?? [])
  }, [task?.id, task?.progress, task?.assigneeIds])

  async function submitProgress(event: FormEvent) {
    event.preventDefault()
    if (!task || savingProgress) return
    if (progressValue === task.progress && !progressNote.trim()) return
    setSavingProgress(true)
    await actions.onProgress(task, progressValue, progressNote)
    setProgressNote('')
    setSavingProgress(false)
  }

  async function submitComment(event: FormEvent) {
    event.preventDefault()
    if (!task || savingComment) return
    if (!comment.trim()) {
      setCommentError('Write a comment before saving.')
      return
    }
    setCommentError('')
    setSavingComment(true)
    await actions.onComment(task, comment)
    setComment('')
    setSavingComment(false)
  }

  async function submitSubtask(event: FormEvent) {
    event.preventDefault()
    if (!task || savingSubtask) return
    if (!subtaskTitle.trim()) {
      setSubtaskError('Enter a subtask title.')
      return
    }
    setSubtaskError('')
    setSavingSubtask(true)
    await actions.onAddSubtask?.(task, subtaskTitle, subtaskParent || undefined)
    setSubtaskTitle('')
    setSavingSubtask(false)
  }

  async function submitAssignment(event: FormEvent) {
    event.preventDefault()
    if (!task || savingAssignment) return
    setSavingAssignment(true)
    await actions.onAssign?.(task, assigneeIds)
    setSavingAssignment(false)
  }

  const stats = task ? getSubtaskStats(task.subtasks) : { total: 0, completed: 0, progress: 0 }
  const isTeamTask = task?.workspace === 'team'
  const calculated = task?.progressMode === 'calculated'

  function renderSubtask(subtask: Subtask, depth = 0) {
    const children = task?.subtasks.filter((item) => item.parentId === subtask.id) ?? []
    return (
      <li key={subtask.id} className="subtask-item" style={{ marginLeft: depth * 16 }}>
        <div className="subtask-row">
          <button
            type="button"
            className="subtask-check"
            onClick={() => task && void actions.onToggleSubtask?.(task, subtask.id)}
            aria-label={`Toggle ${subtask.title}`}
          >
            {subtask.completed && <Check size={13} strokeWidth={3} />}
          </button>
          <span className={subtask.completed ? 'subtask-title done' : 'subtask-title'}>{subtask.title}</span>
          <span className="subtask-percent">{subtask.progress}%</span>
          {perms.edit && (
            <button
              type="button"
              className="subtask-delete"
              onClick={() => task && void actions.onDeleteSubtask?.(task, subtask.id)}
              aria-label={`Remove ${subtask.title}`}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
        {children.length > 0 && <ul className="subtask-tree">{children.map((child) => renderSubtask(child, depth + 1))}</ul>}
      </li>
    )
  }

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title={task?.title ?? 'Task details'}
      description={isTeamTask ? 'Team task details, collaboration, and activity' : 'Complete details, progress, and activity'}
      side="right"
    >
      {task && (
        <div className="detail-panel">
          <div className="detail-badges">
            <PriorityBadge priority={task.priority} />
            <StatusBadge status={task.status} overdue={isOverdue(task)} />
            {isTeamTask && <span className="source-badge">Team task</span>}
          </div>

          <p className="detail-description">{task.description || 'No description added yet.'}</p>

          {intelligentMode && task.status !== 'completed' && task.status !== 'archived' && (
            <IntelligentSuggestion
              createdAt={task.createdAt}
              dueAt={task.originalDueAt ?? task.endAt}
              priority={task.priority}
              category={task.category}
              recurrence={task.recurrence}
              originalPlan={Boolean(task.originalDueAt && task.originalDueAt !== task.endAt)}
              categoryHint={perms.edit ? 'Choose a category in Edit task to get a completion estimate.' : 'A task category is needed for a completion estimate.'}
            />
          )}

          <div className="detail-progress">
            <div className="detail-row-title">
              <span>Current progress {calculated && <small className="calculated-label">calculated</small>}</span>
              <strong>{task.progress}%</strong>
            </div>
            <ProgressBar value={task.progress} />
          </div>

          {isTeamTask && (
            <div className="detail-inline-form">
              <div className="detail-row-title"><span>Progress source</span></div>
              <Select
                value={task.progressMode ?? 'manual'}
                onChange={(event) => void actions.onProgressMode?.(task, event.target.value as ProgressMode)}
                disabled={!perms.edit}
                aria-label="Progress source"
              >
                <option value="manual">Manual</option>
                <option value="calculated">Calculated from subtasks</option>
              </Select>
              <p className="field-hint">
                {calculated
                  ? 'Progress is derived from subtask completion. Edit subtasks below.'
                  : 'Set progress directly with the slider.'}
              </p>
            </div>
          )}

          {!calculated && (
            <form className="detail-inline-form" onSubmit={submitProgress}>
              <div className="detail-row-title">
                <span>Update progress</span>
                <strong>{progressValue}%</strong>
              </div>
              <Input
                type="range"
                min={0}
                max={100}
                step={5}
                value={progressValue}
                onChange={(event) => setProgressValue(Number(event.target.value))}
                aria-label="New progress percentage"
              />
              <Input
                value={progressNote}
                onChange={(event) => setProgressNote(event.target.value)}
                placeholder="Add a note for this update (optional)"
                maxLength={500}
                aria-label="Progress update note"
              />
              <Button type="submit" variant="primary" size="sm" disabled={savingProgress}>
                {savingProgress ? 'Saving…' : 'Save progress'}
              </Button>
            </form>
          )}

          {isTeamTask && (
            <div className="detail-section">
              <h3><UserRound size={15} /> Assigned to</h3>
              {task.assigneeIds.length === 0 ? (
                <p className="detail-muted">Not assigned yet.</p>
              ) : (
                <div className="assignee-list">
                  {task.assigneeIds.map((id) => {
                    const member = members.find((item) => item.userId === id)
                    return (
                      <span key={id} className="assignee-chip">
                        <Avatar name={member?.name ?? 'Member'} size="sm" /> {member?.name ?? 'Member'}
                      </span>
                    )
                  })}
                </div>
              )}
              {perms.assign && members.length > 0 && (
                <form className="detail-inline-form" onSubmit={submitAssignment}>
                  <div className="detail-row-title"><span>Reassign</span></div>
                  <div className="assignee-picker">
                    {members.map((member) => (
                      <label key={member.userId} className="assignee-option">
                        <input
                          type="checkbox"
                          checked={assigneeIds.includes(member.userId)}
                          onChange={() =>
                            setAssigneeIds((current) =>
                              current.includes(member.userId)
                                ? current.filter((id) => id !== member.userId)
                                : [...current, member.userId],
                            )
                          }
                        />
                        <span>{member.name}</span>
                      </label>
                    ))}
                  </div>
                  <Button type="submit" size="sm" variant="primary" disabled={savingAssignment}>
                    {savingAssignment ? 'Saving…' : 'Save assignments'}
                  </Button>
                </form>
              )}
            </div>
          )}

          <div className="detail-section">
            <h3><ListChecks size={15} /> Subtasks · {stats.completed}/{stats.total}</h3>
            {task.subtasks.length > 0 ? (
              <>
                <div className="detail-row-title"><span>Subtask completion</span><strong>{stats.progress}%</strong></div>
                <ProgressBar value={stats.progress} />
                <ul className="subtask-tree">
                  {task.subtasks
                    .filter((item) => !item.parentId)
                    .map((item) => renderSubtask(item))}
                </ul>
              </>
            ) : (
              <p className="detail-muted">No subtasks yet.</p>
            )}
            {perms.subtask && (
              <form className="detail-inline-form" onSubmit={submitSubtask}>
                <Input
                  value={subtaskTitle}
                  onChange={(event) => { setSubtaskTitle(event.target.value); setSubtaskError('') }}
                  placeholder="Add a subtask…"
                  maxLength={160}
                  aria-label="New subtask title"
                  aria-invalid={Boolean(subtaskError)}
                />
                {subtaskError && <p className="field-error">{subtaskError}</p>}
                {task.subtasks.length > 0 && (
                  <Select
                    value={subtaskParent}
                    onChange={(event) => setSubtaskParent(event.target.value)}
                    aria-label="Parent subtask"
                  >
                    <option value="">Top level</option>
                    {task.subtasks.map((item) => (
                      <option key={item.id} value={item.id}>{item.title}</option>
                    ))}
                  </Select>
                )}
                <Button type="submit" size="sm" disabled={savingSubtask}>
                  <Plus size={14} /> {savingSubtask ? 'Adding…' : 'Add subtask'}
                </Button>
              </form>
            )}
          </div>

          <div className="detail-facts">
            <div><CalendarDays size={16} /><span>Starts</span><strong>{formatTaskDate(task.startAt)}</strong></div>
            <div><Clock3 size={16} /><span>Deadline</span><strong>{formatTaskDate(task.endAt)}</strong></div>
            <div><MessageSquare size={16} /><span>Comments</span><strong>{task.comments.length}</strong></div>
            <div><Clock3 size={16} /><span>Created</span><strong>{formatTimestamp(task.createdAt)}</strong></div>
            <div><Clock3 size={16} /><span>Updated</span><strong>{formatTimestamp(task.updatedAt)}</strong></div>
          </div>

          <div className="detail-section">
            <h3>Comments</h3>
            <form className="comment-form" onSubmit={submitComment}>
              <Textarea
                value={comment}
                onChange={(event) => { setComment(event.target.value); setCommentError('') }}
                placeholder="Write a comment…"
                rows={2}
                maxLength={2000}
                aria-label="New comment"
                aria-invalid={Boolean(commentError)}
              />
              {commentError && <p className="field-error">{commentError}</p>}
              <Button type="submit" size="sm" variant="primary" disabled={savingComment}>
                {savingComment ? 'Adding…' : 'Add comment'}
              </Button>
            </form>
            {task.comments.length === 0 ? (
              <p className="detail-muted">No comments yet.</p>
            ) : (
              <ul className="comment-list">
                {task.comments.map((item) => (
                  <li key={item.id}>
                    <div className="entry-head">
                      <strong>{item.authorName}</strong>
                      <span>{formatTimestamp(item.createdAt)}</span>
                    </div>
                    <p>{item.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="detail-section">
            <h3>Activity history</h3>
            <ul className="activity-list">
              {[...task.updates].reverse().map((update) => (
                <li key={update.id}>
                  <span className="activity-dot" aria-hidden="true" />
                  <div>
                    <div className="entry-head">
                      <strong>{update.actorName}</strong>
                      <span>{formatTimestamp(update.createdAt)}</span>
                    </div>
                    <p>{update.message}</p>
                    {update.text && <p className="activity-text">{update.text}</p>}
                    {update.previousProgress !== undefined && update.newProgress !== undefined && (
                      <span className="activity-progress">
                        {update.previousProgress}% → {update.newProgress}%
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="detail-actions">
            {perms.edit && <Button variant="primary" onClick={() => actions.onEdit(task)}><Pencil size={15} /> Edit</Button>}
            <Button onClick={() => void actions.onToggle(task)}>
              <Check size={15} /> {task.status === 'completed' ? 'Reopen' : 'Complete'}
            </Button>
            <Button onClick={() => actions.onDuplicate(task)}><Copy size={15} /> Duplicate</Button>
            {task.status === 'archived' ? (
              <Button onClick={() => void actions.onRestore(task)}><RotateCcw size={15} /> Restore</Button>
            ) : (
              perms.archive && <Button onClick={() => actions.onArchive(task)}><Archive size={15} /> Archive</Button>
            )}
            {perms.remove && <Button variant="danger" onClick={() => actions.onDelete(task)}><Trash2 size={15} /> Delete</Button>}
          </div>
        </div>
      )}
    </Modal>
  )
}
