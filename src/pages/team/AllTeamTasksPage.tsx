import { TeamGate } from '../../components/team/TeamGate'
import { TeamTasksView } from '../../components/team/TeamTasksView'

export function AllTeamTasksPage() {
  return (
    <TeamGate>
      <TeamTasksView title="All Team Tasks" description="Every active task in this workspace." />
    </TeamGate>
  )
}
