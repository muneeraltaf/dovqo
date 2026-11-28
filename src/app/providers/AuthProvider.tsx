import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authService } from '../../services/authService'
import type { User } from '../../types/user'

interface AuthContextValue {
  user: User | null
  users: User[]
  register: (name: string, email: string, password: string) => Promise<User>
  login: (email: string, password: string) => Promise<User>
  logout: () => void
  requestReset: (email: string) => Promise<{ token?: string }>
  resetPassword: (token: string, password: string) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => authService.currentUser())
  const [revision, setRevision] = useState(0)

  useEffect(
    () =>
      authService.subscribe(() => {
        setUser(authService.currentUser())
        setRevision((value) => value + 1)
      }),
    [],
  )

  const refresh = useCallback(() => setUser(authService.currentUser()), [])

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const next = await authService.register(name, email, password)
      refresh()
      return next
    },
    [refresh],
  )

  const login = useCallback(
    async (email: string, password: string) => {
      const next = await authService.login(email, password)
      refresh()
      return next
    },
    [refresh],
  )

  const logout = useCallback(() => {
    authService.logout()
    refresh()
  }, [refresh])

  const resetPassword = useCallback(
    async (token: string, password: string) => {
      await authService.resetPassword(token, password)
      refresh()
    },
    [refresh],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      users: authService.listUsers(),
      register,
      login,
      logout,
      requestReset: authService.requestReset,
      resetPassword,
    }),
    [user, revision, register, login, logout, resetPassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
