import { MyTasksView } from './MyTasksView'

export function CompletedTasksPage() {
  return (
    <MyTasksView
      view="completed"
      title="Completed"
      description="A record of everything you've finished."
      emptyTitle="No completed tasks yet"
      emptyDescription="Tasks you finish will appear here."
    />
  )
}
