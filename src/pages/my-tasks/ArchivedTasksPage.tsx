import { MyTasksView } from './MyTasksView'

export function ArchivedTasksPage() {
  return (
    <MyTasksView
      view="archived"
      title="Archived"
      description="Tasks tucked away but not deleted."
      emptyTitle="Nothing archived"
      emptyDescription="Archived tasks will be kept here."
    />
  )
}
