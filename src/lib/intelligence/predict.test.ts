import { format } from 'date-fns'
import { describe, expect, it } from 'vitest'
import type { Priority, TaskCategory, TaskRecurrence } from '../../types/task'
import references from './model-reference.json'
import { getCompletionPrediction, predictModel } from './predict'

describe('browser model inference', () => {
  it.each(references)('matches the trained models for $lead_days days, $priority, $recurrence, $category', (reference) => {
    const result = predictModel({
      leadDays: reference.lead_days,
      priority: reference.priority as Priority,
      recurrence: reference.recurrence as TaskRecurrence,
      category: reference.category as TaskCategory,
    })
    expect(result.shiftProbability).toBeCloseTo(reference.shift_probability, 12)
    expect(result.rawOffset).toBeCloseTo(reference.raw_offset, 12)
    expect(result.offsetDays).toBe(reference.offset_days)
  })

  it('suggests the original trained models’ calendar date and risk', () => {
    const result = getCompletionPrediction({
      createdAt: '2026-12-18T10:00:00',
      dueAt: '2027-01-03T23:59:00',
      priority: 'low',
      category: 'Software Engineering',
      recurrence: 'non-recurring',
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') throw new Error('Expected prediction')
    expect(result.prediction.leadDays).toBe(16)
    expect(result.prediction.shiftProbability).toBeCloseTo(0.4767984513985099, 12)
    expect(result.prediction.shiftAlert).toBe(true)
    expect(result.prediction.offsetDays).toBe(7)
    expect(format(result.prediction.completionDate, 'yyyy-MM-dd')).toBe('2027-01-10')
  })

  it('handles absent inputs and unsupported date ranges without blocking task creation', () => {
    const input = { createdAt: '2027-01-01T10:00:00', priority: 'medium' as const }
    expect(getCompletionPrediction(input).status).toBe('missing-deadline')
    expect(getCompletionPrediction({ ...input, dueAt: '2027-01-07T10:00:00' }).status).toBe('missing-category')
    expect(getCompletionPrediction({ ...input, dueAt: 'invalid' }).status).toBe('invalid-date')
    expect(getCompletionPrediction({ ...input, dueAt: '2027-01-02T10:00:00' }).status).toBe('outside-range')
    expect(getCompletionPrediction({ ...input, dueAt: '2027-02-01T10:00:00' }).status).toBe('outside-range')
  })

  it('counts calendar days across daylight saving changes and defaults legacy recurrence', () => {
    const common = {
      createdAt: '2027-03-12T23:00:00',
      dueAt: '2027-03-15T01:00:00',
      priority: 'high' as const,
      category: 'Product Design' as const,
    }
    const legacy = getCompletionPrediction(common)
    const explicit = getCompletionPrediction({ ...common, recurrence: 'non-recurring' })
    expect(legacy).toEqual(explicit)
    expect(legacy.status).toBe('ready')
    if (legacy.status !== 'ready') throw new Error('Expected prediction')
    expect(legacy.prediction.leadDays).toBe(3)
  })
})
