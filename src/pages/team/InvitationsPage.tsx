import { useState } from 'react'
import { Check, Mail, X } from 'lucide-react'
import { useAuth } from '../../app/providers/AuthProvider'
import { useTeam } from '../../app/providers/TeamProvider'
import { PageHeader } from '../../components/layout/PageHeader'
import { TaskManagerDialogs } from '../../components/tasks/TaskManagerDialogs'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { useTaskManager } from '../../hooks/useTaskManager'
import { teamService } from '../../services/teamService'
import { formatTimestamp } from '../../lib/dates'

export function InvitationsPage() {
  const { user } = useAuth()
  const team = useTeam()
  const manager = useTaskManager({ workspace: 'team', teamId: team.currentTeamId ?? undefined })
  const [tokens, setTokens] = useState<Record<string, string>>({})

  const incoming = user ? teamService.listInvitationsForUser(user.email) : []
  const outgoing = team.invitations

  function handleAccept(id: string) {
    void team
      .acceptInvitation(id, tokens[id] ?? '')
      .then(() => team.setError(null))
      .catch((acceptError) =>
        team.setError(acceptError instanceof Error ? acceptError.message : 'Could not accept invitation.'),
      )
  }

  function handleDecline(id: string) {
    try {
      team.declineInvitation(id)
      team.setError(null)
    } catch (declineError) {
      team.setError(declineError instanceof Error ? declineError.message : 'Could not decline invitation.')
    }
  }

  function handleRevoke(id: string) {
    try {
      team.revokeInvitation(id)
      team.setError(null)
    } catch (revokeError) {
      team.setError(revokeError instanceof Error ? revokeError.message : 'Could not revoke invitation.')
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Team Workspace"
        title="Invitations"
        description="Accept invitations sent to your email or manage the ones your team sent."
      />

      <div className="members-grid">
        <section className="content-card">
          <div className="card-heading">
            <div><h2><Mail size={15} /> Invitations for you</h2><p>Enter the token you received to accept.</p></div>
          </div>
          {incoming.length === 0 ? (
            <p className="deadline-empty">No invitations for your email.</p>
          ) : (
            <ul className="invitation-list">
              {incoming.map((invitation) => (
                <li key={invitation.id}>
                  <div className="invite-info">
                    <strong>{invitation.teamName}</strong>
                    <span>{invitation.role} · invited {formatTimestamp(invitation.createdAt)}</span>
                    <Badge tone={invitation.status === 'pending' ? 'info' : 'neutral'}>{invitation.status}</Badge>
                  </div>
                  {invitation.status === 'pending' && (
                    <>
                      <Input
                        value={tokens[invitation.id] ?? ''}
                        onChange={(event) =>
                          setTokens((current) => ({ ...current, [invitation.id]: event.target.value }))
                        }
                        placeholder="Invitation token"
                        aria-label={`Token for ${invitation.teamName}`}
                      />
                      <div className="invite-actions">
                        <Button variant="primary" size="sm" onClick={() => handleAccept(invitation.id)}>
                          <Check size={14} /> Accept
                        </Button>
                        <Button size="sm" onClick={() => handleDecline(invitation.id)}>
                          <X size={14} /> Decline
                        </Button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="dashboard-side">
          <section className="content-card">
            <div className="card-heading">
              <div><h2>Sent invitations</h2><p>{team.currentTeam?.name ?? 'Select a workspace to review its invitations'}</p></div>
            </div>
            {outgoing.length === 0 ? (
              <p className="deadline-empty">No invitations sent from this workspace.</p>
            ) : (
              <ul className="invitation-list">
                {outgoing.map((invitation) => (
                  <li key={invitation.id}>
                    <div className="invite-info">
                      <strong>{invitation.email}</strong>
                      <span>{invitation.role} · {invitation.status}</span>
                    </div>
                    {invitation.status === 'pending' && team.can('team:invite') && (
                      <Button size="sm" onClick={() => handleRevoke(invitation.id)}>Revoke</Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <TaskManagerDialogs manager={manager} />
    </div>
  )
}
