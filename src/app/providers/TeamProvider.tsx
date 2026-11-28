import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './AuthProvider'
import { teamService } from '../../services/teamService'
import { hasPermission, type TeamPermission } from '../../lib/permissions'
import type { Invitation, Team, TeamMember, TeamRole } from '../../types/team'

interface TeamContextValue {
  teams: Team[]
  currentTeam: Team | null
  currentTeamId: string | null
  setCurrentTeamId: (id: string | null) => void
  members: TeamMember[]
  invitations: Invitation[]
  role: TeamRole | null
  error: string | null
  setError: (message: string | null) => void
  can: (permission: TeamPermission) => boolean
  createTeam: (name: string, description: string) => Team
  invite: (email: string, role: Exclude<TeamRole, 'owner'>) => Promise<{ token: string }>
  acceptInvitation: (invitationId: string, token: string) => Promise<void>
  declineInvitation: (invitationId: string) => void
  revokeInvitation: (invitationId: string) => void
  removeMember: (userId: string) => void
  changeRole: (userId: string, role: TeamRole) => void
  leaveTeam: () => void
  deleteTeam: () => void
}

const TeamContext = createContext<TeamContextValue | null>(null)

function selectionKey(userId: string): string {
  return `todo-app.team-selection.${userId}`
}

export function TeamProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [revision, setRevision] = useState(0)
  const [currentTeamId, setCurrentTeamIdState] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => teamService.subscribe(() => setRevision((value) => value + 1)), [])

  const teams = useMemo(
    () => (user ? teamService.listTeamsForUser(user.id) : []),
    [user, revision],
  )

  useEffect(() => {
    if (!user) {
      setCurrentTeamIdState(null)
      return
    }
    let stored: string | null = null
    try {
      stored = localStorage.getItem(selectionKey(user.id))
    } catch {
      // Ignore storage failures.
    }
    const initial = teams.find((team) => team.id === stored)?.id ?? teams[0]?.id ?? null
    setCurrentTeamIdState(initial)
  }, [user, teams.length])

  const setCurrentTeamId = useCallback(
    (id: string | null) => {
      setCurrentTeamIdState(id)
      if (user) {
        try {
          if (id) localStorage.setItem(selectionKey(user.id), id)
          else localStorage.removeItem(selectionKey(user.id))
        } catch {
          // Ignore storage failures.
        }
      }
    },
    [user],
  )

  const currentTeam = teams.find((team) => team.id === currentTeamId) ?? null
  const members = useMemo(
    () => (currentTeam ? teamService.listMembers(currentTeam.id) : []),
    [currentTeam?.id, revision, user],
  )
  const role = currentTeam && user ? teamService.getRole(currentTeam.id, user.id) : null
  const can = useCallback(
    (permission: TeamPermission) => (currentTeam && user ? teamService.can(currentTeam.id, user.id, permission) : false),
    [currentTeam?.id, user, revision],
  )

  const withTeam = useCallback(
    <T,>(operation: (teamId: string) => T): T => {
      if (!currentTeam) throw new Error('Create or select a team workspace first.')
      return operation(currentTeam.id)
    },
    [currentTeam?.id],
  )

  const value = useMemo<TeamContextValue>(
    () => ({
      teams,
      currentTeam,
      currentTeamId,
      setCurrentTeamId,
      members,
      invitations: currentTeam ? teamService.listInvitationsForTeam(currentTeam.id) : [],
      role,
      error,
      setError,
      can,
      createTeam: (name, description) => {
        const team = teamService.createTeam(name, description)
        setCurrentTeamId(team.id)
        return team
      },
      invite: (email, inviteRole) =>
        withTeam((teamId) => teamService.invite(teamId, email, inviteRole).then(({ token }) => ({ token }))),
      acceptInvitation: (invitationId, token) => teamService.acceptInvitation(invitationId, token).then(() => undefined),
      declineInvitation: (invitationId) => teamService.declineInvitation(invitationId),
      revokeInvitation: (invitationId) => withTeam((teamId) => teamService.revokeInvitation(teamId, invitationId)),
      removeMember: (userId) => withTeam((teamId) => teamService.removeMember(teamId, userId)),
      changeRole: (userId, nextRole) => withTeam((teamId) => teamService.changeRole(teamId, userId, nextRole)),
      leaveTeam: () => withTeam((teamId) => teamService.leaveTeam(teamId)),
      deleteTeam: () => withTeam((teamId) => teamService.deleteTeam(teamId)),
    }),
    [teams, currentTeam, currentTeamId, setCurrentTeamId, members, role, error, can, withTeam, revision],
  )

  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>
}

export function useTeam(): TeamContextValue {
  const context = useContext(TeamContext)
  if (!context) throw new Error('useTeam must be used inside TeamProvider')
  return context
}

export function canRole(role: TeamRole | null, permission: TeamPermission): boolean {
  return hasPermission(role, permission)
}
