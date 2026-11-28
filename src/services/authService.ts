import { createId } from '../lib/id'
import { LocalStore, isRecord, optionalDate, optionalString } from '../lib/localStore'
import { createSalt, createToken, hashSecret, verifySecret } from '../lib/crypto'
import { taskStorage } from './storage'
import type { PasswordReset, Session, StoredUser } from '../types/auth'
import type { Task } from '../types/task'
import type { User } from '../types/user'

interface AuthData {
  users: StoredUser[]
  sessions: Session[]
  resets: PasswordReset[]
}

const SESSION_KEY = 'todo-app.session.v1'
const MIGRATION_KEY = 'todo-app.legacy-migrated.v1'

const emptyData: AuthData = { users: [], sessions: [], resets: [] }

function asUser(user: StoredUser): User {
  return { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl }
}

function normalizeStoredUser(value: unknown): StoredUser | null {
  if (!isRecord(value) || typeof value.name !== 'string' || typeof value.email !== 'string') return null
  return {
    id: optionalString(value.id) ?? createId(),
    name: value.name,
    email: value.email.toLowerCase(),
    avatarUrl: optionalString(value.avatarUrl),
    passwordHash: optionalString(value.passwordHash) ?? '',
    salt: optionalString(value.salt) ?? '',
    createdAt: optionalDate(value.createdAt) ?? new Date().toISOString(),
  }
}

function normalizeSession(value: unknown): Session | null {
  if (!isRecord(value) || typeof value.userId !== 'string') return null
  return {
    id: optionalString(value.id) ?? createId(),
    userId: value.userId,
    createdAt: optionalDate(value.createdAt) ?? new Date().toISOString(),
    expiresAt: optionalDate(value.expiresAt) ?? new Date().toISOString(),
  }
}

function normalizeReset(value: unknown): PasswordReset | null {
  if (!isRecord(value) || typeof value.userId !== 'string' || typeof value.tokenHash !== 'string') return null
  return {
    id: optionalString(value.id) ?? createId(),
    userId: value.userId,
    tokenHash: value.tokenHash,
    expiresAt: optionalDate(value.expiresAt) ?? new Date().toISOString(),
    usedAt: optionalDate(value.usedAt),
    createdAt: optionalDate(value.createdAt) ?? new Date().toISOString(),
  }
}

function normalizeAuthData(raw: unknown): AuthData {
  if (!isRecord(raw)) return emptyData
  return {
    users: Array.isArray(raw.users) ? raw.users.flatMap((item) => normalizeStoredUser(item) ?? []) : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions.flatMap((item) => normalizeSession(item) ?? []) : [],
    resets: Array.isArray(raw.resets) ? raw.resets.flatMap((item) => normalizeReset(item) ?? []) : [],
  }
}

const store = new LocalStore<AuthData>('todo-app.auth.v1', normalizeAuthData, emptyData)

function getToken(): string | null {
  try {
    // A per-tab token lets two tabs use different accounts against the same
    // shared workspace data. localStorage is the fallback for a fresh tab.
    return sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

function setToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(SESSION_KEY, token)
      localStorage.setItem(SESSION_KEY, token)
    } else {
      sessionStorage.removeItem(SESSION_KEY)
      localStorage.removeItem(SESSION_KEY)
    }
  } catch {
    // Ignore storage failures.
  }
}

function validSession(data: AuthData, token: string | null): Session | null {
  if (!token) return null
  const session = data.sessions.find((item) => item.id === token)
  if (!session || new Date(session.expiresAt).getTime() <= Date.now()) return null
  return session
}

/** Attach pre-account local tasks to the first registered account. */
async function migrateLegacyTasks(userId: string): Promise<void> {
  let migrated = false
  try {
    migrated = localStorage.getItem(MIGRATION_KEY) === 'true'
  } catch {
    // Ignore.
  }
  if (migrated) return

  const tasks = await taskStorage.list()
  const anonymous = tasks.filter(
    (task) => task.workspace === 'personal' && (!task.ownerUserId || task.ownerUserId === 'local-user'),
  )
  if (anonymous.length > 0) {
    await Promise.all(
      anonymous.map((task: Task) =>
        taskStorage.save({
          ...task,
          ownerUserId: userId,
          createdBy: userId,
          progressMode: task.progressMode ?? 'manual',
        }),
      ),
    )
  }

  try {
    localStorage.setItem(MIGRATION_KEY, 'true')
  } catch {
    // Ignore.
  }
}

function validateCredentials(email: string, password: string): void {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new Error('Enter a valid email address.')
  }
  if (!password) throw new Error('Enter your password.')
}

export const authService = {
  subscribe: (listener: (data: AuthData) => void) => store.subscribe(listener),

  currentUser(): User | null {
    const data = store.read()
    const session = validSession(data, getToken())
    if (!session) return null
    const user = data.users.find((item) => item.id === session.userId)
    return user ? asUser(user) : null
  },

  currentUserId(): string | null {
    return this.currentUser()?.id ?? null
  },

  listUsers(): User[] {
    return store.read().users.map(asUser)
  },

  findUserByEmail(email: string): User | null {
    const user = store
      .read()
      .users.find((item) => item.email === email.trim().toLowerCase())
    return user ? asUser(user) : null
  },

  async register(name: string, email: string, password: string): Promise<User> {
    const trimmedName = name.trim()
    const normalizedEmail = email.trim().toLowerCase()
    if (!trimmedName) throw new Error('Enter your name.')
    validateCredentials(normalizedEmail, password)
    if (password.length < 8) throw new Error('Use at least 8 characters for your password.')

    const data = store.read()
    if (data.users.some((user) => user.email === normalizedEmail)) {
      throw new Error('An account with that email already exists.')
    }

    const salt = createSalt()
    const user: StoredUser = {
      id: createId(),
      name: trimmedName,
      email: normalizedEmail,
      passwordHash: await hashSecret(password, salt),
      salt,
      createdAt: new Date().toISOString(),
    }
    const token = createToken()
    const session: Session = {
      id: token,
      userId: user.id,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    }

    store.write({ ...data, users: [...data.users, user], sessions: [...data.sessions, session] })
    setToken(token)
    await migrateLegacyTasks(user.id)
    return asUser(user)
  },

  async login(email: string, password: string): Promise<User> {
    const normalizedEmail = email.trim().toLowerCase()
    validateCredentials(normalizedEmail, password)
    const data = store.read()
    const user = data.users.find((item) => item.email === normalizedEmail)
    if (!user || !(await verifySecret(password, user.salt, user.passwordHash))) {
      throw new Error('Incorrect email or password.')
    }

    const token = createToken()
    const session: Session = {
      id: token,
      userId: user.id,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    }
    store.write({ ...data, sessions: [...data.sessions, session] })
    setToken(token)
    return asUser(user)
  },

  logout(): void {
    const token = getToken()
    const data = store.read()
    if (token) {
      store.write({ ...data, sessions: data.sessions.filter((session) => session.id !== token) })
    }
    setToken(null)
  },

  async requestReset(email: string): Promise<{ token?: string }> {
    const normalizedEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Enter a valid email address.')
    }
    const data = store.read()
    const user = data.users.find((item) => item.email === normalizedEmail)
    if (!user) return {}

    const token = createToken()
    const reset: PasswordReset = {
      id: createId(),
      userId: user.id,
      tokenHash: await hashSecret(token, user.salt),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    }
    store.write({ ...data, resets: [...data.resets, reset] })
    return { token }
  },

  async resetPassword(token: string, password: string): Promise<void> {
    if (password.length < 8) throw new Error('Use at least 8 characters for your password.')
    const trimmedToken = token.trim()
    if (!trimmedToken) throw new Error('Enter your reset token.')

    const data = store.read()
    const now = Date.now()

    // Reset tokens are hashed with the owning user's salt, so verify candidates.
    let matched: PasswordReset | null = null
    let matchedUser: StoredUser | null = null
    for (const candidate of data.resets) {
      if (candidate.usedAt || new Date(candidate.expiresAt).getTime() <= now) continue
      const user = data.users.find((item) => item.id === candidate.userId)
      if (!user) continue
      if (await verifySecret(trimmedToken, user.salt, candidate.tokenHash)) {
        matched = candidate
        matchedUser = user
        break
      }
    }
    if (!matched || !matchedUser) throw new Error('That reset token is invalid or has expired.')

    matchedUser.passwordHash = await hashSecret(password, matchedUser.salt)
    store.write({
      users: data.users.map((user) => (user.id === matchedUser!.id ? matchedUser! : user)),
      sessions: data.sessions.filter((session) => session.userId !== matchedUser!.id),
      resets: data.resets.map((item) => (item.id === matched!.id ? { ...item, usedAt: new Date().toISOString() } : item)),
    })
    setToken(null)
  },
}
