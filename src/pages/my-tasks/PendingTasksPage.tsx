import { MyTasksView } from './MyTasksView'

export function PendingTasksPage() {
  return (
    <MyTasksView
      view="pending"
      title="Pending"
      description="Tasks that are still waiting for you."
      emptyTitle="All caught up"
      emptyDescription="There are no pending tasks right now."
    />
  )
}
