export type TeamRole = 'owner' | 'admin' | 'member'

export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'expired' | 'revoked'

export interface Team {
  id: string
  name: string
  description: string
  ownerId: string
  createdAt: string
  updatedAt: string
}

export interface TeamMember {
  userId: string
  name: string
  email: string
  role: TeamRole
  joinedAt: string
}

export interface Invitation {
  id: string
  teamId: string
  teamName: string
  email: string
  role: Exclude<TeamRole, 'owner'>
  tokenHash: string
  tokenSalt: string
  status: InvitationStatus
  invitedBy: string
  expiresAt: string
  createdAt: string
  respondedAt?: string
}
