import { CircleAlert, X } from 'lucide-react'
import type { useTaskManager } from '../../hooks/useTaskManager'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Modal } from '../ui/Modal'
import { DuplicateDialog } from './DuplicateDialog'
import { TaskDetailPanel } from './TaskDetailPanel'
import { TaskForm } from './TaskForm'

type Manager = ReturnType<typeof useTaskManager>

export function TaskManagerDialogs({ manager }: { manager: Manager }) {
  const confirmCopy = manager.confirm
    ? {
        delete: {
          title: 'Delete this task?',
          description: 'The task will be hidden from every view. This cannot be undone.',
          label: 'Delete task',
          tone: 'danger' as const,
        },
        archive: {
          title: 'Archive this task?',
          description: 'You can restore it later from the Archived view.',
          label: 'Archive task',
          tone: 'primary' as const,
        },
        'clear-completed': {
          title: 'Archive all completed tasks?',
          description: 'Completed tasks will move to Archived and can be restored individually.',
          label: 'Archive all',
          tone: 'primary' as const,
        },
        'remove-member': {
          title: 'Remove this member?',
          description: 'They will lose access to this workspace and its tasks.',
          label: 'Remove member',
          tone: 'danger' as const,
        },
        'leave-team': {
          title: 'Leave this workspace?',
          description: 'You will no longer see its tasks or members.',
          label: 'Leave workspace',
          tone: 'danger' as const,
        },
        'delete-team': {
          title: 'Delete this workspace?',
          description: 'All team tasks, memberships, and invitations will be removed.',
          label: 'Delete workspace',
          tone: 'danger' as const,
        },
      }[manager.confirm.kind]
    : null

  const detailPermissions = manager.detailTask ? manager.permissionsFor(manager.detailTask) : undefined
  const teamError = manager.team.error

  return (
    <>
      {manager.mutationError && (
        <div className="mutation-error" role="alert">
          <CircleAlert size={17} />
          <span>{manager.mutationError}</span>
          <button type="button" onClick={manager.clearMutationError} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}

      {teamError && (
        <div className="mutation-error" role="alert">
          <CircleAlert size={17} />
          <span>{teamError}</span>
          <button type="button" onClick={() => manager.team.setError(null)} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}

      <Modal
        open={manager.formOpen}
        onClose={manager.closeForm}
        title={manager.editingTask ? 'Edit task' : 'New task'}
        description={manager.editingTask ? 'Update the details below.' : 'Capture the details and create a task.'}
      >
        <TaskForm
          key={manager.editingTask?.id ?? 'new'}
          initial={manager.editingTask}
          onSubmit={manager.submitForm}
          onCancel={manager.closeForm}
          submitLabel={manager.editingTask ? 'Save changes' : 'Create task'}
          members={manager.members}
          isTeam={manager.isTeam}
          initialStatus={manager.createStatus}
        />
      </Modal>

      <TaskDetailPanel
        task={manager.detailTask}
        actions={manager.actions}
        onClose={manager.closeDetail}
        members={manager.members}
        permissions={detailPermissions}
      />

      <DuplicateDialog
        taskTitle={manager.duplicateTask?.title ?? null}
        isTeam={manager.duplicateTask?.workspace === 'team'}
        busy={manager.mutating}
        onConfirm={(options) => void manager.confirmDuplicate(options)}
        onCancel={manager.cancelDuplicate}
      />

      <ConfirmDialog
        open={Boolean(manager.confirm && confirmCopy)}
        title={confirmCopy?.title ?? 'Please confirm'}
        description={confirmCopy?.description ?? ''}
        confirmLabel={confirmCopy?.label ?? 'Confirm'}
        tone={confirmCopy?.tone ?? 'danger'}
        busy={manager.mutating}
        onConfirm={() => void manager.confirmAction()}
        onCancel={manager.cancelConfirm}
      />

      {manager.mutating && !manager.confirm && !manager.duplicateTask && (
        <div className="saving-indicator" role="status">Saving…</div>
      )}
    </>
  )
}
