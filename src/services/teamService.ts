import { createId } from '../lib/id'
import { LocalStore, isRecord, optionalDate, optionalString } from '../lib/localStore'
import { createSalt, createToken, hashSecret, verifySecret } from '../lib/crypto'
import { hasPermission, type TeamPermission } from '../lib/permissions'
import { authService } from './authService'
import type { Invitation, InvitationStatus, Team, TeamMember, TeamRole } from '../types/team'
import type { User } from '../types/user'

export interface Membership {
  teamId: string
  userId: string
  role: TeamRole
  joinedAt: string
}

interface TeamData {
  teams: Team[]
  memberships: Membership[]
  invitations: Invitation[]
}

const emptyData: TeamData = { teams: [], memberships: [], invitations: [] }
const INVITE_TTL = 7 * 24 * 60 * 60 * 1000

const roles: TeamRole[] = ['owner', 'admin', 'member']
const invitationStatuses: InvitationStatus[] = ['pending', 'accepted', 'declined', 'expired', 'revoked']

function normalizeTeam(value: unknown): Team | null {
  if (!isRecord(value) || typeof value.name !== 'string') return null
  return {
    id: optionalString(value.id) ?? createId(),
    name: value.name,
    description: optionalString(value.description) ?? '',
    ownerId: optionalString(value.ownerId) ?? '',
    createdAt: optionalDate(value.createdAt) ?? new Date().toISOString(),
    updatedAt: optionalDate(value.updatedAt) ?? new Date().toISOString(),
  }
}

function normalizeMembership(value: unknown): Membership | null {
  if (!isRecord(value) || typeof value.teamId !== 'string' || typeof value.userId !== 'string') return null
  return {
    teamId: value.teamId,
    userId: value.userId,
    role: roles.includes(value.role as TeamRole) ? (value.role as TeamRole) : 'member',
    joinedAt: optionalDate(value.joinedAt) ?? new Date().toISOString(),
  }
}

function normalizeInvitation(value: unknown): Invitation | null {
  if (!isRecord(value) || typeof value.email !== 'string' || typeof value.teamId !== 'string') return null
  return {
    id: optionalString(value.id) ?? createId(),
    teamId: value.teamId,
    teamName: optionalString(value.teamName) ?? '',
    email: value.email.toLowerCase(),
    role: value.role === 'admin' ? 'admin' : 'member',
    tokenHash: optionalString(value.tokenHash) ?? '',
    tokenSalt: optionalString(value.tokenSalt) ?? '',
    status: invitationStatuses.includes(value.status as InvitationStatus)
      ? (value.status as InvitationStatus)
      : 'pending',
    invitedBy: optionalString(value.invitedBy) ?? '',
    expiresAt: optionalDate(value.expiresAt) ?? new Date().toISOString(),
    createdAt: optionalDate(value.createdAt) ?? new Date().toISOString(),
    respondedAt: optionalDate(value.respondedAt),
  }
}

function normalizeTeamData(raw: unknown): TeamData {
  if (!isRecord(raw)) return emptyData
  return {
    teams: Array.isArray(raw.teams) ? raw.teams.flatMap((item) => normalizeTeam(item) ?? []) : [],
    memberships: Array.isArray(raw.memberships)
      ? raw.memberships.flatMap((item) => normalizeMembership(item) ?? [])
      : [],
    invitations: Array.isArray(raw.invitations)
      ? raw.invitations.flatMap((item) => normalizeInvitation(item) ?? [])
      : [],
  }
}

const store = new LocalStore<TeamData>('todo-app.teams.v1', normalizeTeamData, emptyData)

function requireUser(): User {
  const user = authService.currentUser()
  if (!user) throw new Error('Please sign in to continue.')
  return user
}

function expireInvitations(data: TeamData): TeamData {
  const now = Date.now()
  let changed = false
  const invitations = data.invitations.map((invitation) => {
    if (invitation.status === 'pending' && new Date(invitation.expiresAt).getTime() <= now) {
      changed = true
      return { ...invitation, status: 'expired' as const }
    }
    return invitation
  })
  return changed ? { ...data, invitations } : data
}

function assertPermission(teamId: string, userId: string, permission: TeamPermission): TeamRole {
  const role = teamService.getRole(teamId, userId)
  if (!role || !hasPermission(role, permission)) {
    throw new Error('You do not have permission to do that.')
  }
  return role
}

export const teamService = {
  subscribe: (listener: (data: TeamData) => void) => store.subscribe(listener),

  listTeams(): Team[] {
    return store.read().teams
  },

  listTeamsForUser(userId: string): Team[] {
    const data = expireInvitations(store.read())
    const ids = new Set(data.memberships.filter((member) => member.userId === userId).map((member) => member.teamId))
    return data.teams.filter((team) => ids.has(team.id))
  },

  getTeam(teamId: string): Team | null {
    return store.read().teams.find((team) => team.id === teamId) ?? null
  },

  getRole(teamId: string, userId: string): TeamRole | null {
    return store.read().memberships.find((item) => item.teamId === teamId && item.userId === userId)?.role ?? null
  },

  listMembers(teamId: string): TeamMember[] {
    const data = store.read()
    return data.memberships
      .filter((membership) => membership.teamId === teamId)
      .flatMap((membership) => {
        const user = authService.listUsers().find((item) => item.id === membership.userId)
        if (!user) return []
        return [
          {
            userId: user.id,
            name: user.name,
            email: user.email,
            role: membership.role,
            joinedAt: membership.joinedAt,
          },
        ]
      })
  },

  isMember(teamId: string, userId: string): boolean {
    return teamService.getRole(teamId, userId) !== null
  },

  can(teamId: string, userId: string, permission: TeamPermission): boolean {
    return hasPermission(teamService.getRole(teamId, userId), permission)
  },

  createTeam(name: string, description = ''): Team {
    const user = requireUser()
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Enter a team name.')
    if (trimmed.length > 80) throw new Error('Keep the team name under 80 characters.')

    const now = new Date().toISOString()
    const team: Team = {
      id: createId(),
      name: trimmed,
      description: description.trim(),
      ownerId: user.id,
      createdAt: now,
      updatedAt: now,
    }
    const membership: Membership = { teamId: team.id, userId: user.id, role: 'owner', joinedAt: now }
    const data = store.read()
    store.write({ ...data, teams: [team, ...data.teams], memberships: [...data.memberships, membership] })
    return team
  },

  async invite(teamId: string, email: string, role: Exclude<TeamRole, 'owner'>): Promise<{ invitation: Invitation; token: string }> {
    const user = requireUser()
    assertPermission(teamId, user.id, 'team:invite')
    const normalizedEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new Error('Enter a valid email address.')

    const target = authService.findUserByEmail(normalizedEmail)
    if (!target) throw new Error('No registered account uses that email address.')

    const team = teamService.getTeam(teamId)
    if (!team) throw new Error('Workspace not found.')
    if (teamService.isMember(teamId, target.id)) throw new Error('That user is already a member.')

    const data = expireInvitations(store.read())
    if (
      data.invitations.some(
        (item) => item.teamId === teamId && item.email === normalizedEmail && item.status === 'pending',
      )
    ) {
      throw new Error('A pending invitation already exists for that email.')
    }

    const token = createToken()
    const tokenSalt = createSalt()
    const invitation: Invitation = {
      id: createId(),
      teamId,
      teamName: team.name,
      email: normalizedEmail,
      role,
      tokenHash: await hashSecret(token, tokenSalt),
      tokenSalt,
      status: 'pending',
      invitedBy: user.id,
      expiresAt: new Date(Date.now() + INVITE_TTL).toISOString(),
      createdAt: new Date().toISOString(),
    }
    store.write({ ...data, invitations: [invitation, ...data.invitations] })
    return { invitation, token }
  },

  listInvitationsForUser(email: string): Invitation[] {
    const data = expireInvitations(store.read())
    const normalized = email.trim().toLowerCase()
    if (data.invitations.some((item) => item.status === 'expired' && new Date(item.expiresAt).getTime() <= Date.now())) {
      store.write(data)
    }
    return data.invitations.filter((item) => item.email === normalized)
  },

  listInvitationsForTeam(teamId: string): Invitation[] {
    return expireInvitations(store.read()).invitations.filter((item) => item.teamId === teamId)
  },

  async acceptInvitation(invitationId: string, token: string): Promise<TeamMember> {
    const user = requireUser()
    const data = expireInvitations(store.read())
    const invitation = data.invitations.find((item) => item.id === invitationId)
    if (!invitation) throw new Error('Invitation not found.')
    if (invitation.email !== user.email) throw new Error('This invitation was sent to a different email address.')
    if (invitation.status !== 'pending') throw new Error('This invitation is no longer pending.')
    if (!(await verifySecret(token.trim(), invitation.tokenSalt, invitation.tokenHash))) {
      throw new Error('That invitation token is invalid.')
    }
    if (teamService.isMember(invitation.teamId, user.id)) {
      store.write({
        ...data,
        invitations: data.invitations.map((item) =>
          item.id === invitation.id ? { ...item, status: 'accepted' as const, respondedAt: new Date().toISOString() } : item,
        ),
      })
      throw new Error('You are already a member of that workspace.')
    }

    const membership: Membership = {
      teamId: invitation.teamId,
      userId: user.id,
      role: invitation.role,
      joinedAt: new Date().toISOString(),
    }
    store.write({
      ...data,
      memberships: [...data.memberships, membership],
      invitations: data.invitations.map((item) =>
        item.id === invitation.id ? { ...item, status: 'accepted' as const, respondedAt: new Date().toISOString() } : item,
      ),
    })

    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: invitation.role,
      joinedAt: membership.joinedAt,
    }
  },

  declineInvitation(invitationId: string): void {
    const user = requireUser()
    const data = store.read()
    const invitation = data.invitations.find((item) => item.id === invitationId)
    if (!invitation) throw new Error('Invitation not found.')
    if (invitation.email !== user.email) throw new Error('This invitation was sent to a different email address.')
    if (invitation.status !== 'pending') throw new Error('This invitation is no longer pending.')

    store.write({
      ...data,
      invitations: data.invitations.map((item) =>
        item.id === invitationId ? { ...item, status: 'declined' as const, respondedAt: new Date().toISOString() } : item,
      ),
    })
  },

  revokeInvitation(teamId: string, invitationId: string): void {
    const user = requireUser()
    assertPermission(teamId, user.id, 'team:invite')
    const data = store.read()
    store.write({
      ...data,
      invitations: data.invitations.map((item) =>
        item.id === invitationId && item.teamId === teamId ? { ...item, status: 'revoked' as const } : item,
      ),
    })
  },

  removeMember(teamId: string, targetUserId: string): void {
    const user = requireUser()
    const actorRole = assertPermission(teamId, user.id, 'team:members:remove')
    const team = teamService.getTeam(teamId)
    if (team?.ownerId === targetUserId) throw new Error('The workspace owner cannot be removed.')
    if (targetUserId === user.id) throw new Error('Use “Leave workspace” instead.')

    const targetRole = teamService.getRole(teamId, targetUserId)
    if (!targetRole) throw new Error('That user is not a member.')
    if (actorRole !== 'owner' && targetRole === 'admin') {
      throw new Error('Only the owner can remove an admin.')
    }

    const data = store.read()
    store.write({ ...data, memberships: data.memberships.filter((item) => !(item.teamId === teamId && item.userId === targetUserId)) })
  },

  changeRole(teamId: string, targetUserId: string, role: TeamRole): void {
    const user = requireUser()
    assertPermission(teamId, user.id, 'team:roles:manage')
    const team = teamService.getTeam(teamId)
    if (team?.ownerId === targetUserId) throw new Error('The workspace owner role cannot be changed.')
    if (role === 'owner') throw new Error('Ownership cannot be assigned here.')

    const data = store.read()
    if (!data.memberships.some((item) => item.teamId === teamId && item.userId === targetUserId)) {
      throw new Error('That user is not a member.')
    }
    store.write({
      ...data,
      memberships: data.memberships.map((item) =>
        item.teamId === teamId && item.userId === targetUserId ? { ...item, role } : item,
      ),
    })
  },

  leaveTeam(teamId: string): void {
    const user = requireUser()
    assertPermission(teamId, user.id, 'team:leave')
    const team = teamService.getTeam(teamId)
    if (team?.ownerId === user.id) {
      throw new Error('Transfer or delete the workspace before leaving as owner.')
    }

    const data = store.read()
    store.write({ ...data, memberships: data.memberships.filter((item) => !(item.teamId === teamId && item.userId === user.id)) })
  },

  deleteTeam(teamId: string): void {
    const user = requireUser()
    assertPermission(teamId, user.id, 'team:delete')
    const data = store.read()
    store.write({
      teams: data.teams.filter((team) => team.id !== teamId),
      memberships: data.memberships.filter((item) => item.teamId !== teamId),
      invitations: data.invitations.filter((item) => item.teamId !== teamId),
    })
  },
}
