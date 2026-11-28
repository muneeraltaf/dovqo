import { beforeEach, describe, expect, it } from 'vitest'
import { resetStorage } from '../test/setup'
import { authService } from './authService'
import { taskService } from './taskService'

beforeEach(() => resetStorage())

describe('auth service', () => {
  it('registers, persists a session, logs out, and logs back in', async () => {
    const user = await authService.register('Ada', 'ada@example.com', 'password123')
    expect(user.email).toBe('ada@example.com')
    expect(authService.currentUser()?.id).toBe(user.id)

    // A fresh tab starts from the localStorage fallback.
    sessionStorage.removeItem('todo-app.session.v1')
    expect(authService.currentUser()?.id).toBe(user.id)

    authService.logout()
    expect(authService.currentUser()).toBeNull()
    await expect(authService.login('ada@example.com', 'password123')).resolves.toMatchObject({
      email: 'ada@example.com',
    })
  })

  it('rejects duplicate emails, invalid passwords, and incorrect credentials', async () => {
    await authService.register('Ada', 'ada@example.com', 'password123')

    await expect(authService.register('Other', 'ADA@example.com', 'password123')).rejects.toThrow(/already exists/i)
    await expect(authService.register('Short', 'short@example.com', '123')).rejects.toThrow(/8 characters/i)
    await expect(authService.login('ada@example.com', 'wrong-password')).rejects.toThrow(/incorrect/i)
    await expect(authService.login('missing@example.com', 'password123')).rejects.toThrow(/incorrect/i)
  })

  it('resets a password with a single-use token', async () => {
    await authService.register('Ada', 'ada@example.com', 'password123')
    authService.logout()

    const { token } = await authService.requestReset('ada@example.com')
    expect(token).toBeTruthy()
    await expect(authService.resetPassword(token!, 'new-password')).resolves.toBeUndefined()
    await expect(authService.resetPassword(token!, 'another-password')).rejects.toThrow(/invalid or has expired/i)

    await expect(authService.login('ada@example.com', 'password123')).rejects.toThrow(/incorrect/i)
    await expect(authService.login('ada@example.com', 'new-password')).resolves.toMatchObject({
      email: 'ada@example.com',
    })
  })

  it('does not disclose whether a reset email exists', async () => {
    await expect(authService.requestReset('nobody@example.com')).resolves.toEqual({})
  })

  it('attaches legacy personal tasks to the first account and isolates later accounts', async () => {
    localStorage.setItem(
      'todo-app.tasks.v2',
      JSON.stringify([
        {
          id: 'legacy-task',
          title: 'Legacy personal task',
          workspace: 'personal',
          createdBy: 'local-user',
          status: 'todo',
          progress: 0,
        },
      ]),
    )

    await authService.register('First', 'first@example.com', 'password123')
    const firstTasks = await taskService.list()
    expect(firstTasks).toHaveLength(1)
    expect(firstTasks[0].ownerUserId).toBe(authService.currentUserId())

    await authService.register('Second', 'second@example.com', 'password456')
    expect(await taskService.list()).toEqual([])
    expect(() => taskService.edit(firstTasks[0], { title: 'Hijacked' })).toThrow(/not found/i)

    await authService.login('first@example.com', 'password123')
    expect((await taskService.list()).map((task) => task.title)).toEqual(['Legacy personal task'])
  })
})
