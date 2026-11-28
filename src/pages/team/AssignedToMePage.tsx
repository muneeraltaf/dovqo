import { TeamGate } from '../../components/team/TeamGate'
import { TeamTasksView } from '../../components/team/TeamTasksView'

export function AssignedToMePage() {
  return (
    <TeamGate>
      <TeamTasksView title="Assigned to Me" description="Work your teammates have handed to you." mode="assigned" />
    </TeamGate>
  )
}
