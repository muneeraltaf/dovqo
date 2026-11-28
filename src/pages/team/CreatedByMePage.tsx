import { TeamGate } from '../../components/team/TeamGate'
import { TeamTasksView } from '../../components/team/TeamTasksView'

export function CreatedByMePage() {
  return (
    <TeamGate>
      <TeamTasksView title="Created by Me" description="Tasks you added to this workspace." mode="created" />
    </TeamGate>
  )
}
