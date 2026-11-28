import { MyTasksView } from './MyTasksView'

export function OverdueTasksPage() {
  return (
    <MyTasksView
      view="overdue"
      title="Overdue"
      description="Tasks whose due date has passed."
      emptyTitle="Nothing overdue"
      emptyDescription="You're keeping everything on schedule."
    />
  )
}
