import { addDays, differenceInCalendarDays, isValid, parseISO } from 'date-fns'
import { TASK_CATEGORIES, TASK_RECURRENCES, type Priority, type TaskCategory, type TaskRecurrence } from '../../types/task'
import model from './model.json'

interface ModelInput {
  leadDays: number
  priority: Priority
  recurrence: TaskRecurrence
  category: TaskCategory
}

export interface PredictionInput {
  createdAt: string
  dueAt?: string
  priority: Priority
  recurrence?: TaskRecurrence
  category?: TaskCategory
}

export interface CompletionPrediction {
  shiftProbability: number
  shiftAlert: boolean
  completionDate: Date
  offsetDays: number
  leadDays: number
}

export type PredictionResult =
  | { status: 'ready'; prediction: CompletionPrediction }
  | { status: 'missing-deadline' | 'missing-category' | 'outside-range' | 'invalid-date' }

export const SUPPORTED_LEAD_RANGE = model.trainingLeadRange

function preprocess(input: ModelInput): number[] {
  const { leadMean, leadScale, priorities, recurrences, categories } = model.preprocessing
  return [
    (input.leadDays - leadMean) / leadScale,
    ...priorities.map((value) => Number(value === input.priority)),
    ...recurrences.map((value) => Number(value === input.recurrence)),
    ...categories.map((value) => Number(value === input.category)),
  ]
}

function predictTree(tree: number[][], features: number[]): number {
  let index = 0
  while (tree[index].length !== 1) {
    const [feature, threshold, left, right] = tree[index]
    index = features[feature] <= threshold ? left : right
  }
  return tree[index][0]
}

// Match numpy.rint used by the original regression evaluation, including ties.
function roundCalendarDays(value: number): number {
  const lower = Math.floor(value)
  return value - lower === 0.5 ? (lower % 2 === 0 ? lower : lower + 1) : Math.round(value)
}

/** Evaluate the exported fitted pipelines on the same four training features. */
export function predictModel(input: ModelInput) {
  const features = preprocess(input)
  const logit = model.classifier.coefficients.reduce(
    (sum, coefficient, index) => sum + coefficient * features[index],
    model.classifier.intercept,
  )
  const shiftProbability = 1 / (1 + Math.exp(-logit))
  const rawOffset = model.regressor.trees.reduce(
    (sum, tree) => sum + predictTree(tree, features),
    model.regressor.baseline,
  )
  const roundedOffset = Math.max(-input.leadDays, roundCalendarDays(rawOffset))
  const offsetDays = roundedOffset === 0 ? 0 : roundedOffset

  return { shiftProbability, rawOffset, offsetDays, shiftAlert: shiftProbability >= model.shiftThreshold }
}

/** A creation-time estimate in calendar days, using the local dates the user sees. */
export function getCompletionPrediction(input: PredictionInput): PredictionResult {
  if (!input.dueAt) return { status: 'missing-deadline' }
  const created = parseISO(input.createdAt)
  const due = parseISO(input.dueAt)
  if (!isValid(created) || !isValid(due)) return { status: 'invalid-date' }
  const leadDays = differenceInCalendarDays(due, created)
  const [minimum, maximum] = SUPPORTED_LEAD_RANGE
  if (leadDays < minimum || leadDays > maximum) return { status: 'outside-range' }
  if (!input.category || !TASK_CATEGORIES.includes(input.category)) return { status: 'missing-category' }
  const recurrence = input.recurrence && TASK_RECURRENCES.includes(input.recurrence)
    ? input.recurrence
    : 'non-recurring'
  const prediction = predictModel({ leadDays, priority: input.priority, category: input.category, recurrence })

  return {
    status: 'ready',
    prediction: {
      shiftProbability: prediction.shiftProbability,
      shiftAlert: prediction.shiftAlert,
      offsetDays: prediction.offsetDays,
      completionDate: addDays(due, prediction.offsetDays),
      leadDays,
    },
  }
}
