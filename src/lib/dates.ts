import {
  addDays,
  format,
  isAfter,
  isBefore,
  isToday,
  isTomorrow,
  isValid,
  parseISO,
} from 'date-fns'

function toDate(value?: string): Date | null {
  if (!value) return null
  const date = parseISO(value)
  return isValid(date) ? date : null
}

export function toDateTimeInput(value?: string): string {
  const date = toDate(value)
  if (!date) return ''
  return format(date, "yyyy-MM-dd'T'HH:mm")
}

export function fromDateTimeInput(value: string): string | undefined {
  if (!isValidDateTimeInput(value)) return undefined
  const date = new Date(value)
  return isValid(date) ? date.toISOString() : undefined
}

export function isValidDateTimeInput(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false
  const date = new Date(value)
  return isValid(date) && toDateTimeInput(date.toISOString()) === value
}

export function isValidDateTimeValue(value: string): boolean {
  return isValid(parseISO(value))
}

export function formatTaskDate(value?: string): string {
  const date = toDate(value)
  if (!date) return 'No date'
  if (isToday(date)) return `Today · ${format(date, 'h:mm a')}`
  if (isTomorrow(date)) return `Tomorrow · ${format(date, 'h:mm a')}`
  return format(date, 'MMM d · h:mm a')
}

export function formatTimestamp(value: string): string {
  const date = toDate(value)
  return date ? format(date, 'MMM d, yyyy · h:mm a') : 'Unknown date'
}

export function isPastDate(value?: string): boolean {
  const date = toDate(value)
  return date !== null && isBefore(date, new Date())
}

export function isDueToday(value?: string): boolean {
  const date = toDate(value)
  return date !== null && isToday(date)
}

export function isDueWithinDays(value: string | undefined, days: number): boolean {
  const date = toDate(value)
  if (!date) return false
  const now = new Date()
  return isAfter(date, now) && isBefore(date, addDays(now, days))
}
