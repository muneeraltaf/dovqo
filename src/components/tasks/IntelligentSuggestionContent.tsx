import { format, parseISO } from 'date-fns'
import { CalendarCheck, Sparkles } from 'lucide-react'
import { getCompletionPrediction, SUPPORTED_LEAD_RANGE, type PredictionInput } from '../../lib/intelligence/predict'

export interface IntelligentSuggestionProps extends PredictionInput {
  originalPlan?: boolean
  categoryHint?: string
}

export default function IntelligentSuggestionContent({ originalPlan, categoryHint, ...input }: IntelligentSuggestionProps) {
  const result = getCompletionPrediction(input)
  if (result.status !== 'ready') {
    const [minimum, maximum] = SUPPORTED_LEAD_RANGE
    const messages = {
      'missing-deadline': 'Choose a deadline to get a completion estimate.',
      'missing-category': categoryHint ?? 'Choose a category to get a completion estimate.',
      'outside-range': `Estimates are available for deadlines ${minimum}–${maximum} days after task creation.`,
      'invalid-date': 'Enter a valid deadline to get a completion estimate.',
    }
    return <p className="intelligence-hint" role="status">{messages[result.status]}</p>
  }

  const { prediction } = result
  const days = Math.abs(prediction.offsetDays)
  const difference = prediction.offsetDays === 0
    ? 'On the planned deadline'
    : `${days} ${days === 1 ? 'day' : 'days'} ${prediction.offsetDays > 0 ? 'after' : 'before'} the planned deadline`

  return (
    <div className="intelligence-suggestion" role="status" aria-live="polite">
      <div className="intelligence-suggestion-heading">
        <Sparkles size={16} aria-hidden="true" />
        <span>{originalPlan ? 'Original plan estimate' : 'Intelligent suggestion'}</span>
      </div>
      <div className="intelligence-suggestion-grid">
        <div className="intelligence-completion">
          <span>Suggested completion</span>
          <strong><CalendarCheck size={16} aria-hidden="true" /> {format(prediction.completionDate, 'EEE, MMM d, yyyy')}</strong>
          <small>{difference}</small>
        </div>
        <div className="intelligence-risk">
          <span>Deadline shift risk</span>
          <strong>{Math.round(prediction.shiftProbability * 100)}%</strong>
          <small className={prediction.shiftAlert ? 'intelligence-risk-alert' : ''}>
            {prediction.shiftAlert ? 'Elevated risk' : 'Lower risk'}
          </small>
        </div>
      </div>
      <p>{originalPlan && input.dueAt
        ? `Based on the original deadline of ${format(parseISO(input.dueAt), 'MMM d, yyyy')}.`
        : 'Estimated from similar historical tasks.'}</p>
    </div>
  )
}
