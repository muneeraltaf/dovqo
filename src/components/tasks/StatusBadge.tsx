import { TASK_STATUS_LABELS } from '../../lib/taskLabels'
import type { TaskStatus } from '../../types/task'
import { Badge } from '../ui/Badge'

const tones = {
  todo: 'neutral',
  in_progress: 'info',
  blocked: 'urgent',
  completed: 'success',
  archived: 'neutral',
} as const

export function StatusBadge({ status, overdue = false }: { status: TaskStatus; overdue?: boolean }) {
  if (overdue && status !== 'completed' && status !== 'archived') {
    return <Badge tone="urgent">Overdue</Badge>
  }
  return <Badge tone={tones[status]}>{TASK_STATUS_LABELS[status]}</Badge>
}
