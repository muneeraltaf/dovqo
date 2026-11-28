import { MyTasksView } from './MyTasksView'

export function AllTasksPage() {
  return (
    <MyTasksView
      view="all"
      title="All Tasks"
      description="Everything you're working on, in one place."
      emptyTitle="Your list is ready"
      emptyDescription="Create your first task to get started."
    />
  )
}
