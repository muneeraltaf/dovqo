import type { TeamRole } from '../types/team'

export type TeamPermission =
  | 'team:view'
  | 'team:members:view'
  | 'team:invite'
  | 'team:members:remove'
  | 'team:roles:manage'
  | 'team:leave'
  | 'team:delete'
  | 'task:create'
  | 'task:edit:any'
  | 'task:edit:own'
  | 'task:assign:any'
  | 'task:assign:own'
  | 'task:archive:any'
  | 'task:archive:own'
  | 'task:delete:any'
  | 'task:delete:own'
  | 'task:comment'
  | 'task:progress'

const all: TeamPermission[] = [
  'team:view',
  'team:members:view',
  'team:invite',
  'team:members:remove',
  'team:roles:manage',
  'team:leave',
  'team:delete',
  'task:create',
  'task:edit:any',
  'task:edit:own',
  'task:assign:any',
  'task:assign:own',
  'task:archive:any',
  'task:archive:own',
  'task:delete:any',
  'task:delete:own',
  'task:comment',
  'task:progress',
]

const roleGrants: Record<TeamRole, TeamPermission[]> = {
  owner: all,
  admin: [
    'team:view',
    'team:members:view',
    'team:invite',
    'team:members:remove',
    'team:leave',
    'task:create',
    'task:edit:any',
    'task:edit:own',
    'task:assign:any',
    'task:assign:own',
    'task:archive:any',
    'task:archive:own',
    'task:delete:any',
    'task:delete:own',
    'task:comment',
    'task:progress',
  ],
  member: [
    'team:view',
    'team:members:view',
    'team:leave',
    'task:create',
    'task:edit:own',
    'task:assign:own',
    'task:archive:own',
    'task:delete:own',
    'task:comment',
    'task:progress',
  ],
}

export function hasPermission(role: TeamRole | null, permission: TeamPermission): boolean {
  return role !== null && roleGrants[role].includes(permission)
}

export const roleDescriptions: Record<TeamRole, string> = {
  owner: 'Full control, including roles and workspace deletion',
  admin: 'Manages members, invitations, and every task',
  member: 'Works on assigned and self-created tasks',
}
