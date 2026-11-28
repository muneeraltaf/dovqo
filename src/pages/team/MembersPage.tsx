import { useState, type FormEvent } from 'react'
import { Crown, LogOut, Mail, Shield, Trash2, UserMinus, Users } from 'lucide-react'
import { useAuth } from '../../app/providers/AuthProvider'
import { useTeam } from '../../app/providers/TeamProvider'
import { PageHeader } from '../../components/layout/PageHeader'
import { TaskManagerDialogs } from '../../components/tasks/TaskManagerDialogs'
import { TeamGate } from '../../components/team/TeamGate'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { useTaskManager } from '../../hooks/useTaskManager'
import { roleDescriptions } from '../../lib/permissions'
import type { TeamRole } from '../../types/team'

export function MembersPage() {
  return (
    <TeamGate>
      <MembersContent />
    </TeamGate>
  )
}

function MembersContent() {
  const team = useTeam()
  const { user } = useAuth()
  const manager = useTaskManager({ workspace: 'team', teamId: team.currentTeamId ?? undefined })
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Exclude<TeamRole, 'owner'>>('member')
  const [inviteToken, setInviteToken] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submitInvite(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await team.invite(email, role)
      setInviteToken(result.token)
      setEmail('')
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : 'Invitation could not be sent.')
    } finally {
      setBusy(false)
    }
  }

  function changeRole(userId: string, nextRole: string) {
    try {
      team.changeRole(userId, nextRole as TeamRole)
      team.setError(null)
    } catch (roleError) {
      team.setError(roleError instanceof Error ? roleError.message : 'Role could not be changed.')
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={team.currentTeam?.name ?? 'Team'}
        title="Members"
        description={`${team.members.length} people in this workspace.`}
        actions={team.can('team:delete') ? <Button variant="danger" onClick={manager.requestTeamDeletion}><Trash2 size={15} /> Delete workspace</Button> : undefined}
      />

      <div className="members-grid">
        <section className="content-card">
          <div className="card-heading"><div><h2>Workspace members</h2><p>Roles control what each person can manage.</p></div></div>
          <ul className="member-list">
            {team.members.map((member) => {
              const isOwner = team.currentTeam?.ownerId === member.userId
              return (
                <li key={member.userId}>
                  <Avatar name={member.name} />
                  <div className="member-info">
                    <strong>{member.name} {member.userId === user?.id && <small>(you)</small>}</strong>
                    <span>{member.email}</span>
                  </div>
                  {isOwner ? (
                    <Badge tone="info"><Crown size={12} /> Owner</Badge>
                  ) : team.can('team:roles:manage') ? (
                    <Select
                      value={member.role}
                      onChange={(event) => changeRole(member.userId, event.target.value)}
                      aria-label={`Role for ${member.name}`}
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                    </Select>
                  ) : (
                    <Badge tone={member.role === 'admin' ? 'info' : 'neutral'}>{member.role}</Badge>
                  )}
                  {!isOwner && team.can('team:members:remove') && member.userId !== user?.id && (
                    <button
                      type="button"
                      className="danger-icon"
                      onClick={() => manager.requestMemberRemoval(member.userId)}
                      aria-label={`Remove ${member.name}`}
                    >
                      <UserMinus size={15} />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          {team.can('team:leave') && team.currentTeam?.ownerId !== user?.id && (
            <div className="member-foot">
              <Button onClick={manager.requestLeaveTeam}><LogOut size={15} /> Leave workspace</Button>
            </div>
          )}
        </section>

        <aside className="dashboard-side">
          {team.can('team:invite') ? (
            <section className="content-card">
              <div className="card-heading"><div><h2><Mail size={15} /> Invite a teammate</h2><p>They need a registered account with the same email.</p></div></div>
              <form className="team-create-form" onSubmit={submitInvite}>
                <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teammate@example.com" aria-label="Invitee email" />
                <Select value={role} onChange={(event) => setRole(event.target.value as Exclude<TeamRole, 'owner'>)} aria-label="Invite role">
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </Select>
                {error && <p className="field-error">{error}</p>}
                <Button type="submit" variant="primary" disabled={busy}><Users size={15} /> {busy ? 'Inviting…' : 'Send invitation'}</Button>
              </form>
              {inviteToken && (
                <div className="invite-token">
                  <strong>Share this invitation token</strong>
                  <code>{inviteToken}</code>
                  <p>The teammate signs in, opens Invitations, and pastes this token to accept.</p>
                </div>
              )}
            </section>
          ) : (
            <section className="content-card"><p className="deadline-empty">Only owners and admins can invite teammates.</p></section>
          )}

          <section className="content-card">
            <div className="card-heading"><div><h2><Shield size={15} /> Role permissions</h2><p>Enforced in the app services.</p></div></div>
            <ul className="role-list">
              {(Object.keys(roleDescriptions) as TeamRole[]).map((item) => (
                <li key={item}><strong>{item}</strong><span>{roleDescriptions[item]}</span></li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <TaskManagerDialogs manager={manager} />
    </div>
  )
}
