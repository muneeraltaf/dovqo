import { beforeEach, describe, expect, it } from 'vitest'
import { emitStorageEvent, resetStorage } from '../test/setup'
import { authService } from './authService'
import { teamService } from './teamService'
import { taskService } from './taskService'
import type { Task } from '../types/task'
import type { User } from '../types/user'

const PASSWORD = 'password123'
const SESSION_KEY = 'todo-app.session.v1'
const TEAMS_KEY = 'todo-app.teams.v1'
const TASKS_KEY = 'todo-app.tasks.v2'

async function register(name: string, email: string): Promise<{ user: User; token: string }> {
  const user = await authService.register(name, email, PASSWORD)
  return { user, token: sessionStorage.getItem(SESSION_KEY)! }
}

async function login(email: string): Promise<{ user: User; token: string }> {
  const user = await authService.login(email, PASSWORD)
  return { user, token: sessionStorage.getItem(SESSION_KEY)! }
}

function useToken(token: string): void {
  sessionStorage.setItem(SESSION_KEY, token)
}

async function acceptInvite(userToken: string, invitationId: string, token: string): Promise<void> {
  useToken(userToken)
  await teamService.acceptInvitation(invitationId, token)
}

async function latestTask(id: string): Promise<Task> {
  const task = (await taskService.list()).find((item) => item.id === id)
  if (!task) throw new Error('Task not found in current scope')
  return task
}

beforeEach(() => resetStorage())

describe('team workspaces and collaboration', () => {
  it('creates a workspace, invites a registered email, and accepts the invitation', async () => {
    const owner = await register('Owner', 'owner@example.com')
    const invitee = await register('Invitee', 'invitee@example.com')
    useToken(owner.token)

    const team = teamService.createTeam('Product', 'Launch planning')
    expect(teamService.getRole(team.id, owner.user.id)).toBe('owner')
    expect(teamService.listTeamsForUser(owner.user.id)).toHaveLength(1)

    await expect(teamService.invite(team.id, 'missing@example.com', 'member')).rejects.toThrow(/registered account/i)
    const { invitation, token } = await teamService.invite(team.id, 'INVITEE@example.com', 'admin')
    expect(invitation.email).toBe('invitee@example.com')

    useToken(invitee.token)
    expect(teamService.listTeamsForUser(invitee.user.id)).toHaveLength(0)
    const incoming = teamService.listInvitationsForUser(invitee.user.email)
    expect(incoming).toHaveLength(1)
    await expect(teamService.acceptInvitation(invitation.id, 'wrong-token')).rejects.toThrow(/invalid/i)

    await teamService.acceptInvitation(invitation.id, token)
    expect(teamService.getRole(team.id, invitee.user.id)).toBe('admin')
    expect(teamService.listTeamsForUser(invitee.user.id).map((item) => item.id)).toEqual([team.id])
    expect(teamService.listInvitationsForUser(invitee.user.email)[0].status).toBe('accepted')
    await expect(teamService.acceptInvitation(invitation.id, token)).rejects.toThrow(/no longer pending/i)
  })

  it('supports declining invitations and removing or revoking members', async () => {
    const owner = await register('Owner', 'owner@example.com')
    const invitee = await register('Invitee', 'invitee@example.com')
    useToken(owner.token)
    const team = teamService.createTeam('Ops')

    const first = await teamService.invite(team.id, invitee.user.email, 'member')
    await expect(teamService.invite(team.id, invitee.user.email, 'member')).rejects.toThrow(/pending invitation/i)

    useToken(invitee.token)
    teamService.declineInvitation(first.invitation.id)
    expect(teamService.listInvitationsForUser(invitee.user.email)[0].status).toBe('declined')

    useToken(owner.token)
    const second = await teamService.invite(team.id, invitee.user.email, 'member')
    await acceptInvite(invitee.token, second.invitation.id, second.token)
    useToken(owner.token)
    expect(teamService.listMembers(team.id)).toHaveLength(2)

    teamService.removeMember(team.id, invitee.user.id)
    expect(teamService.isMember(team.id, invitee.user.id)).toBe(false)
    expect(teamService.getRole(team.id, owner.user.id)).toBe('owner')
    expect(() => teamService.removeMember(team.id, owner.user.id)).toThrow(/owner cannot be removed/i)

    const third = await register('Third', 'third@example.com')
    useToken(owner.token)
    const thirdInvite = await teamService.invite(team.id, third.user.email, 'member')
    teamService.revokeInvitation(team.id, thirdInvite.invitation.id)
    expect(teamService.listInvitationsForTeam(team.id).find((item) => item.id === thirdInvite.invitation.id)?.status).toBe(
      'revoked',
    )
  })

  it('enforces owner, admin, and member permissions', async () => {
    const owner = await register('Owner', 'owner@example.com')
    const admin = await register('Admin', 'admin@example.com')
    const member = await register('Member', 'member@example.com')
    useToken(owner.token)

    const team = teamService.createTeam('Permissions')
    const adminInvite = await teamService.invite(team.id, admin.user.email, 'admin')
    const memberInvite = await teamService.invite(team.id, member.user.email, 'member')
    await acceptInvite(admin.token, adminInvite.invitation.id, adminInvite.token)
    await acceptInvite(member.token, memberInvite.invitation.id, memberInvite.token)
    useToken(owner.token)

    const assigned = await taskService.create({
      title: 'Shared task',
      workspace: 'team',
      teamId: team.id,
      assigneeIds: [member.user.id],
    })

    useToken(admin.token)
    expect(teamService.can(team.id, admin.user.id, 'team:invite')).toBe(true)
    expect(teamService.can(team.id, admin.user.id, 'task:edit:any')).toBe(true)
    await expect(taskService.edit(assigned, { title: 'Admin edit' })).resolves.toMatchObject({ title: 'Admin edit' })
    expect(() => teamService.changeRole(team.id, member.user.id, 'admin')).toThrow(/permission/i)
    expect(() => teamService.deleteTeam(team.id)).toThrow(/permission/i)

    useToken(member.token)
    await expect(teamService.invite(team.id, 'nobody@example.com', 'member')).rejects.toThrow(/permission/i)
    expect(() => teamService.removeMember(team.id, admin.user.id)).toThrow(/permission/i)
    expect(() => teamService.changeRole(team.id, member.user.id, 'admin')).toThrow(/permission/i)
    await expect(taskService.addComment(assigned, 'Member comment')).resolves.toMatchObject({
      comments: [{ body: 'Member comment' }],
    })
    await expect(taskService.setProgress(assigned, 40, 'Starting')).resolves.toMatchObject({ progress: 40 })
    await expect(taskService.edit(assigned, { title: 'Member edit' })).resolves.toMatchObject({ title: 'Member edit' })

    useToken(owner.token)
    const unassigned = await taskService.create({
      title: 'Owner only',
      workspace: 'team',
      teamId: team.id,
      assigneeIds: [],
    })
    useToken(member.token)
    expect(() => taskService.edit(unassigned, { title: 'Not allowed' })).toThrow(/permission/i)
    expect(() => taskService.remove(unassigned)).toThrow(/permission/i)
    expect(() => taskService.setAssignees(unassigned, [member.user.id])).toThrow(/permission/i)

    useToken(owner.token)
    const assignedToMember = await taskService.setAssignees(unassigned, [member.user.id])
    useToken(member.token)
    await expect(
      taskService.setAssignees(assignedToMember, [member.user.id, admin.user.id]),
    ).resolves.toMatchObject({ assigneeIds: [member.user.id, admin.user.id] })
    await expect(taskService.edit(assignedToMember, { title: 'Now allowed' })).resolves.toMatchObject({
      title: 'Now allowed',
    })
  })

  it('shares team tasks across members and supports configurable duplication', async () => {
    const owner = await register('Owner', 'owner@example.com')
    const member = await register('Member', 'member@example.com')
    useToken(owner.token)

    const team = teamService.createTeam('Delivery')
    const invite = await teamService.invite(team.id, member.user.email, 'member')
    await acceptInvite(member.token, invite.invitation.id, invite.token)
    useToken(owner.token)

    const source = await taskService.create({
      title: 'Release checklist',
      description: 'Ship the feature',
      startAt: '2030-01-01T09:00:00.000Z',
      endAt: '2030-01-02T09:00:00.000Z',
      priority: 'urgent',
      workspace: 'team',
      teamId: team.id,
      assigneeIds: [member.user.id],
      progressMode: 'calculated',
    })
    const withSubtask = await taskService.addSubtask(source, 'Verify build')
    const sourceWithProgress = await taskService.setSubtaskProgress(withSubtask, withSubtask.subtasks[0].id, 100)

    useToken(member.token)
    expect((await taskService.list()).map((task) => task.title)).toContain('Release checklist')

    useToken(owner.token)
    const minimal = await taskService.duplicate(sourceWithProgress, {
      description: false,
      dates: false,
      priority: false,
      subtasks: false,
      assignments: false,
    })
    expect(minimal.description).toBe('')
    expect(minimal.startAt).toBeUndefined()
    expect(minimal.endAt).toBeUndefined()
    expect(minimal.priority).toBe('medium')
    expect(minimal.subtasks).toEqual([])
    expect(minimal.assigneeIds).toEqual([])
    expect(minimal.progressMode).toBe('manual')
    expect(minimal.progress).toBe(0)
    expect(minimal.updates[0].type).toBe('duplicated')

    const full = await taskService.duplicate(sourceWithProgress, {
      description: true,
      dates: true,
      priority: true,
      subtasks: true,
      assignments: true,
    })
    expect(full.description).toBe('Ship the feature')
    expect(full.endAt).toBe(sourceWithProgress.endAt)
    expect(full.priority).toBe('urgent')
    expect(full.assigneeIds).toEqual([member.user.id])
    expect(full.subtasks).toHaveLength(1)
    expect(full.subtasks[0].id).not.toBe(sourceWithProgress.subtasks[0].id)
    expect(full.subtasks[0].progress).toBe(0)
    expect(full.updates[0].type).toBe('duplicated')
  })

  it('calculates nested subtask progress and auto-completes at 100%', async () => {
    const { user, token } = await register('Owner', 'owner@example.com')
    useToken(token)
    const team = teamService.createTeam('Nested')
    const task = await taskService.create({
      title: 'Nested work',
      workspace: 'team',
      teamId: team.id,
      assigneeIds: [user.id],
    })

    const withParent = await taskService.addSubtask(task, 'Parent')
    const withChild = await taskService.addSubtask(withParent, 'Child', withParent.subtasks[0].id)
    const withSibling = await taskService.addSubtask(withChild, 'Sibling')
    const calculated = await taskService.setProgressMode(withSibling, 'calculated')
    expect(calculated.progressMode).toBe('calculated')
    expect(() => taskService.setProgress(calculated, 75)).toThrow(/calculated/i)

    const childId = calculated.subtasks.find((item) => item.title === 'Child')!.id
    const siblingId = calculated.subtasks.find((item) => item.title === 'Sibling')!.id

    const halfway = await taskService.setSubtaskProgress(calculated, childId, 100)
    expect(halfway.progress).toBe(50)
    expect(halfway.status).toBe('todo')

    const complete = await taskService.setSubtaskProgress(halfway, siblingId, 100)
    expect(complete.progress).toBe(100)
    expect(complete.status).toBe('completed')
    expect(complete.updates.at(-1)?.type).toBe('completed')

    const reopened = await taskService.toggleSubtask(complete, childId)
    expect(reopened.progress).toBe(50)
    expect(reopened.status).toBe('todo')
    expect(reopened.updates.at(-1)?.type).toBe('reopened')

    const deleted = await taskService.deleteSubtask(reopened, withSibling.subtasks[0].id)
    expect(deleted.subtasks).toHaveLength(1)
  })

  it('keeps an append-only activity history with actor attribution', async () => {
    const owner = await register('Owner', 'owner@example.com')
    const member = await register('Member', 'member@example.com')
    useToken(owner.token)

    const team = teamService.createTeam('History')
    const invite = await teamService.invite(team.id, member.user.email, 'member')
    await acceptInvite(member.token, invite.invitation.id, invite.token)
    useToken(owner.token)

    const created = await taskService.create({
      title: 'Audited task',
      workspace: 'team',
      teamId: team.id,
      assigneeIds: [],
    })

    useToken(member.token)
    const commented = await taskService.addComment(created, 'Looking good')
    expect(commented.comments[0]).toMatchObject({ body: 'Looking good', authorName: 'Member' })
    expect(commented.updates.map((update) => update.type)).toEqual(['created', 'comment'])
    expect(commented.updates[1]).toMatchObject({ actorName: 'Member', text: 'Looking good' })

    const progressed = await taskService.setProgress(commented, 60, 'More done')
    expect(progressed.updates.map((update) => update.type)).toEqual(['created', 'comment', 'progress'])
    expect(progressed.version).toBe(3)
  })

  it('syncs external tab changes and survives logout/login', async () => {
    const owner = await register('Owner', 'owner@example.com')
    const member = await register('Member', 'member@example.com')
    useToken(owner.token)
    const team = teamService.createTeam('Live')
    const invite = await teamService.invite(team.id, member.user.email, 'member')
    await acceptInvite(member.token, invite.invitation.id, invite.token)
    useToken(owner.token)

    const teamEvents: number[] = []
    const unsubscribeTeams = teamService.subscribe(() => teamEvents.push(teamService.listTeams().length))
    const rawTeams = JSON.parse(localStorage.getItem(TEAMS_KEY) ?? '{}')
    const now = new Date().toISOString()
    rawTeams.teams = [
      ...rawTeams.teams,
      {
        id: 'tab-team',
        name: 'From another tab',
        description: '',
        ownerId: owner.user.id,
        createdAt: now,
        updatedAt: now,
      },
    ]
    rawTeams.memberships = [
      ...(rawTeams.memberships ?? []),
      { teamId: 'tab-team', userId: owner.user.id, role: 'owner', joinedAt: now },
    ]
    localStorage.setItem(TEAMS_KEY, JSON.stringify(rawTeams))
    emitStorageEvent(TEAMS_KEY)
    expect(teamEvents.length).toBeGreaterThan(0)
    unsubscribeTeams()

    let received: Task[] = []
    const unsubscribeTasks = taskService.subscribe((tasks) => {
      received = tasks
    })

    useToken(member.token)
    const rawTasks: unknown[] = JSON.parse(localStorage.getItem(TASKS_KEY) ?? '[]')
    rawTasks.unshift({
      id: 'tab-task',
      workspace: 'team',
      teamId: team.id,
      createdBy: member.user.id,
      title: 'Created in another tab',
      description: '',
      priority: 'medium',
      progress: 0,
      progressMode: 'manual',
      status: 'todo',
      assigneeIds: [],
      subtasks: [],
      comments: [],
      updates: [],
      version: 1,
      createdAt: now,
      updatedAt: now,
    })
    localStorage.setItem(TASKS_KEY, JSON.stringify(rawTasks))
    useToken(owner.token)
    emitStorageEvent(TASKS_KEY)

    expect(received.map((task) => task.title)).toContain('Created in another tab')
    unsubscribeTasks()

    const persisted = await taskService.create({
      title: 'Persisted task',
      workspace: 'team',
      teamId: team.id,
      assigneeIds: [owner.user.id],
    })
    const beforeLogout = await taskService.list()
    authService.logout()
    await login(owner.user.email)
    expect((await taskService.list()).map((task) => task.id)).toEqual(beforeLogout.map((task) => task.id))
    expect((await latestTask(persisted.id)).title).toBe('Persisted task')
    expect(teamService.listTeamsForUser(owner.user.id).map((item) => item.id)).toEqual([team.id, 'tab-team'])
  })
})
