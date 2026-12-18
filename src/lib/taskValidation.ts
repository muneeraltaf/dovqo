import { isValidDateTimeValue } from './dates'
import { TASK_STATUSES } from './taskLabels'
import { TASK_CATEGORIES, TASK_RECURRENCES } from '../types/task'
import type { TaskDraft } from '../types/task'

export interface TaskFormErrors {
  title?: string
  startAt?: string
  endAt?: string
  progress?: string
  status?: string
  category?: string
  recurrence?: string
}

export function validateTaskDraft(draft: TaskDraft): TaskFormErrors {
  const errors: TaskFormErrors = {}

  if (!draft.title || !draft.title.trim()) {
    errors.title = 'A task title is required.'
  } else if (draft.title.trim().length > 160) {
    errors.title = 'Keep the title under 160 characters.'
  }

  if (draft.startAt && !isValidDateTimeValue(draft.startAt)) {
    errors.startAt = 'Enter a valid start date and time.'
  }
  if (draft.endAt && !isValidDateTimeValue(draft.endAt)) {
    errors.endAt = 'Enter a valid deadline date and time.'
  }
  if (
    !errors.startAt &&
    !errors.endAt &&
    draft.startAt &&
    draft.endAt &&
    new Date(draft.startAt).getTime() > new Date(draft.endAt).getTime()
  ) {
    errors.endAt = 'The deadline must be after the start date.'
  }

  if (
    draft.progress !== undefined &&
    (!Number.isFinite(draft.progress) || draft.progress < 0 || draft.progress > 100)
  ) {
    errors.progress = 'Progress must be between 0% and 100%.'
  }

  if (draft.status && !TASK_STATUSES.includes(draft.status)) {
    errors.status = 'Choose a valid status.'
  }

  if (draft.category !== undefined && !TASK_CATEGORIES.includes(draft.category)) {
    errors.category = 'Choose a valid category.'
  }

  if (draft.recurrence !== undefined && !TASK_RECURRENCES.includes(draft.recurrence)) {
    errors.recurrence = 'Choose a valid recurrence.'
  }

  return errors
}

export function hasValidationErrors(errors: TaskFormErrors): boolean {
  return Object.keys(errors).length > 0
}
