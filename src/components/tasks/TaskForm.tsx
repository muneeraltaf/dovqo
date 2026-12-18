import { useEffect, useState, type FormEvent } from 'react'
import { Sparkles } from 'lucide-react'
import { useIntelligentMode } from '../../app/providers/IntelligentModeProvider'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'
import { Textarea } from '../ui/Textarea'
import { fromDateTimeInput, toDateTimeInput } from '../../lib/dates'
import { TASK_STATUSES, TASK_STATUS_LABELS } from '../../lib/taskLabels'
import { hasValidationErrors, validateTaskDraft, type TaskFormErrors } from '../../lib/taskValidation'
import { TASK_CATEGORIES, TASK_RECURRENCES, type Priority, type ProgressMode, type Task, type TaskCategory, type TaskDraft, type TaskRecurrence, type TaskStatus } from '../../types/task'
import type { TeamMember } from '../../types/team'
import { IntelligentModeSwitch } from './IntelligentModeSwitch'
import { IntelligentSuggestion } from './IntelligentSuggestion'

interface TaskFormProps {
  initial?: Task | null
  onSubmit: (draft: TaskDraft) => void | Promise<void>
  onCancel?: () => void
  submitLabel?: string
  members?: TeamMember[]
  isTeam?: boolean
  initialStatus?: TaskStatus
}

export function TaskForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel = 'Create task',
  members = [],
  isTeam = false,
  initialStatus = 'todo',
}: TaskFormProps) {
  const { enabled: intelligentMode } = useIntelligentMode()
  const [title, setTitle] = useState(initial?.title ?? '')
  const [status, setStatus] = useState<TaskStatus>(initial?.status ?? initialStatus)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? 'medium')
  const [category, setCategory] = useState<TaskCategory | ''>(initial?.category ?? '')
  const [recurrence, setRecurrence] = useState<TaskRecurrence>(initial?.recurrence ?? 'non-recurring')
  const [startAt, setStartAt] = useState(toDateTimeInput(initial?.startAt))
  const [endAt, setEndAt] = useState(toDateTimeInput(initial?.endAt))
  const [progress, setProgress] = useState(initial?.progress ?? 0)
  const [progressMode, setProgressMode] = useState<ProgressMode>(initial?.progressMode ?? 'manual')
  const [assigneeIds, setAssigneeIds] = useState<string[]>(initial?.assigneeIds ?? [])
  const [errors, setErrors] = useState<TaskFormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setTitle(initial?.title ?? '')
    setDescription(initial?.description ?? '')
    setStatus(initial?.status ?? initialStatus)
    setPriority(initial?.priority ?? 'medium')
    setCategory(initial?.category ?? '')
    setRecurrence(initial?.recurrence ?? 'non-recurring')
    setStartAt(toDateTimeInput(initial?.startAt))
    setEndAt(toDateTimeInput(initial?.endAt))
    setProgress(initial?.progress ?? 0)
    setProgressMode(initial?.progressMode ?? 'manual')
    setAssigneeIds(initial?.assigneeIds ?? [])
    setErrors({})
  }, [initial, initialStatus])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitting) return

    const saveRecurrence = intelligentMode || initial?.recurrence !== undefined || category !== '' || recurrence !== 'non-recurring'
    const rawDraft: TaskDraft = {
      title,
      description,
      priority,
      category: category || undefined,
      recurrence: saveRecurrence ? recurrence : undefined,
      startAt: startAt || undefined,
      endAt: endAt || undefined,
      progress,
      progressMode,
      status: initial ? undefined : status,
      assigneeIds: isTeam ? assigneeIds : undefined,
    }
    const nextErrors = validateTaskDraft(rawDraft)
    setErrors(nextErrors)
    if (hasValidationErrors(nextErrors)) return

    const draft: TaskDraft = {
      ...rawDraft,
      startAt: fromDateTimeInput(startAt),
      endAt: fromDateTimeInput(endAt),
    }

    setSubmitting(true)
    try {
      await onSubmit(draft)
    } finally {
      setSubmitting(false)
    }
  }

  function toggleAssignee(userId: string) {
    setAssigneeIds((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId],
    )
  }

  const originalDeadline = initial?.originalDueAt ?? initial?.endAt
  const forecastDeadline = originalDeadline ?? fromDateTimeInput(endAt)
  const isOriginalPlan = Boolean(originalDeadline && toDateTimeInput(originalDeadline) !== endAt)
  const predictionRelevant = status !== 'completed' && status !== 'archived' && progress < 100

  return (
    <form className="task-form" onSubmit={handleSubmit} noValidate>
      <div className="form-field">
        <label htmlFor="task-title">Title</label>
        <Input
          id="task-title"
          value={title}
          onChange={(event) => { setTitle(event.target.value); setErrors((current) => ({ ...current, title: undefined })) }}
          placeholder="What needs to be done?"
          maxLength={160}
          autoFocus
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? 'task-title-error' : undefined}
          className={errors.title ? 'input-invalid' : ''}
        />
        {errors.title && <p className="field-error" id="task-title-error">{errors.title}</p>}
      </div>

      <div className="form-field">
        <label htmlFor="task-description">Description</label>
        <Textarea
          id="task-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Add a little more detail (optional)"
          rows={3}
          maxLength={2000}
        />
      </div>

      {!initial && (
        <div className="form-field">
          <label htmlFor="task-status">Status</label>
          <Select
            id="task-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as TaskStatus)
              setErrors((current) => ({ ...current, status: undefined }))
            }}
            aria-invalid={Boolean(errors.status)}
          >
            {TASK_STATUSES.map((item) => (
              <option key={item} value={item}>{TASK_STATUS_LABELS[item]}</option>
            ))}
          </Select>
          {errors.status && <p className="field-error">{errors.status}</p>}
        </div>
      )}

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="task-priority">Priority</label>
          <Select
            id="task-priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as Priority)}
          >
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </div>
        <div className="form-field">
          <label htmlFor="task-progress">Progress · {progress}%</label>
          <Input
            id="task-progress"
            type="range"
            min={0}
            max={100}
            step={5}
            value={progress}
            onChange={(event) => {
              setProgress(Number(event.target.value))
              setErrors((current) => ({ ...current, progress: undefined }))
            }}
            aria-invalid={Boolean(errors.progress)}
          />
          {errors.progress && <p className="field-error">{errors.progress}</p>}
        </div>
      </div>

      {isTeam && (
        <div className="form-field">
          <label htmlFor="task-progress-mode">Progress source</label>
          <Select
            id="task-progress-mode"
            value={progressMode}
            onChange={(event) => setProgressMode(event.target.value as ProgressMode)}
          >
            <option value="manual">Manual progress</option>
            <option value="calculated">Calculated from subtasks</option>
          </Select>
          <p className="field-hint">
            {progressMode === 'calculated'
              ? 'Progress comes from subtask completion and cannot be edited directly.'
              : 'You control progress directly on the task.'}
          </p>
        </div>
      )}

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="task-start">Start</label>
          <Input
            id="task-start"
            type="datetime-local"
            value={startAt}
            onChange={(event) => {
              setStartAt(event.target.value)
              setErrors((current) => ({ ...current, startAt: undefined, endAt: undefined }))
            }}
            aria-invalid={Boolean(errors.startAt)}
            className={errors.startAt ? 'input-invalid' : ''}
          />
          {errors.startAt && <p className="field-error">{errors.startAt}</p>}
        </div>
        <div className="form-field">
          <label htmlFor="task-end">Deadline</label>
          <Input
            id="task-end"
            type="datetime-local"
            value={endAt}
            onChange={(event) => {
              setEndAt(event.target.value)
              setErrors((current) => ({ ...current, endAt: undefined }))
            }}
            aria-invalid={Boolean(errors.endAt)}
            className={errors.endAt ? 'input-invalid' : ''}
          />
          {errors.endAt && <p className="field-error">{errors.endAt}</p>}
        </div>
      </div>

      <section className="intelligence-options" aria-label="Intelligent task estimates">
        <div className="intelligence-options-header">
          <div className="intelligence-options-copy">
            <Sparkles size={17} aria-hidden="true" />
            <div>
              <strong>Intelligent mode</strong>
              <p>Get completion estimates and deadline shift risk.</p>
            </div>
          </div>
          <IntelligentModeSwitch />
        </div>
        {intelligentMode && (
          <>
            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="task-category">Category</label>
                <Select
                  id="task-category"
                  value={category}
                  onChange={(event) => {
                    setCategory(event.target.value as TaskCategory | '')
                    setErrors((current) => ({ ...current, category: undefined }))
                  }}
                  aria-invalid={Boolean(errors.category)}
                >
                  <option value="">Select a category</option>
                  {TASK_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                </Select>
                {errors.category && <p className="field-error">{errors.category}</p>}
              </div>
              <div className="form-field">
                <label htmlFor="task-recurrence">Recurrence</label>
                <Select
                  id="task-recurrence"
                  value={recurrence}
                  onChange={(event) => {
                    setRecurrence(event.target.value as TaskRecurrence)
                    setErrors((current) => ({ ...current, recurrence: undefined }))
                  }}
                  aria-invalid={Boolean(errors.recurrence)}
                >
                  {TASK_RECURRENCES.map((item) => (
                    <option key={item} value={item}>{item === 'non-recurring' ? 'Non-recurring' : item[0].toUpperCase() + item.slice(1)}</option>
                  ))}
                </Select>
                {errors.recurrence && <p className="field-error">{errors.recurrence}</p>}
                <p className="field-hint">Used to estimate timing.</p>
              </div>
            </div>
            {predictionRelevant && (
              <IntelligentSuggestion
                createdAt={initial?.createdAt ?? new Date().toISOString()}
                dueAt={forecastDeadline}
                priority={priority}
                category={category || undefined}
                recurrence={recurrence}
                originalPlan={isOriginalPlan}
              />
            )}
          </>
        )}
      </section>

      {isTeam && members.length > 0 && (
        <div className="form-field">
          <span className="form-label">Assignees</span>
          <div className="assignee-picker">
            {members.map((member) => (
              <label key={member.userId} className="assignee-option">
                <input
                  type="checkbox"
                  checked={assigneeIds.includes(member.userId)}
                  onChange={() => toggleAssignee(member.userId)}
                />
                <span>{member.name}</span>
                <small>{member.role}</small>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="form-actions">
        {onCancel && <Button onClick={onCancel} disabled={submitting}>Cancel</Button>}
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
