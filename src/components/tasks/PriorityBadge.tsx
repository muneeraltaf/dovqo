import type { Priority } from '../../types/task'
import { Badge } from '../ui/Badge'

const tones = {
  urgent: 'urgent',
  high: 'high',
  medium: 'medium',
  low: 'low',
} as const

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge tone={tones[priority]}>{priority}</Badge>
}
