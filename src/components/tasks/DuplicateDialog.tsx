import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { DEFAULT_DUPLICATE_OPTIONS } from '../../services/taskService'
import type { DuplicateOptions } from '../../types/task'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

const fields: { key: keyof DuplicateOptions; label: string; hint: string }[] = [
  { key: 'description', label: 'Description', hint: 'Copy the task description' },
  { key: 'dates', label: 'Dates', hint: 'Copy start and deadline' },
  { key: 'priority', label: 'Priority', hint: 'Keep the same priority' },
  { key: 'subtasks', label: 'Subtasks', hint: 'Copy the subtask tree (fresh progress)' },
  { key: 'assignments', label: 'Assignments', hint: 'Copy assigned members (team tasks)' },
]

export function DuplicateDialog({
  taskTitle,
  isTeam,
  busy,
  onConfirm,
  onCancel,
}: {
  taskTitle: string | null
  isTeam: boolean
  busy?: boolean
  onConfirm: (options: DuplicateOptions) => void
  onCancel: () => void
}) {
  const [options, setOptions] = useState<DuplicateOptions>(DEFAULT_DUPLICATE_OPTIONS)

  useEffect(() => {
    setOptions(DEFAULT_DUPLICATE_OPTIONS)
  }, [taskTitle])

  return (
    <Modal
      open={Boolean(taskTitle)}
      onClose={onCancel}
      title="Duplicate task"
      description={`Choose what to copy from “${taskTitle ?? ''}”.`}
    >
      <div className="duplicate-options">
        {fields.map((field) => {
          const disabled = field.key === 'assignments' && !isTeam
          return (
            <label key={field.key} className={`duplicate-option ${disabled ? 'is-disabled' : ''}`}>
              <input
                type="checkbox"
                checked={disabled ? false : options[field.key]}
                disabled={disabled}
                onChange={(event) =>
                  setOptions((current) => ({ ...current, [field.key]: event.target.checked }))
                }
              />
              <span>
                <strong>{field.label}</strong>
                <small>{field.hint}</small>
              </span>
            </label>
          )
        })}
        <p className="field-hint">The copy gets a new ID and its own progress history. Comments are never copied.</p>
      </div>
      <div className="confirm-actions">
        <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant="primary" onClick={() => onConfirm(options)} disabled={busy}>
          <Copy size={15} /> {busy ? 'Duplicating…' : 'Duplicate'}
        </Button>
      </div>
    </Modal>
  )
}
