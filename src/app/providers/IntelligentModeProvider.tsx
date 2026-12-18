import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './AuthProvider'

const PREFERENCE_KEY = 'todo-app.intelligent-mode.v1'

interface IntelligentModeContextValue {
  enabled: boolean
  setEnabled: (enabled: boolean) => void
}

const IntelligentModeContext = createContext<IntelligentModeContextValue | null>(null)

function readPreference(userId: string): boolean {
  try {
    return localStorage.getItem(`${PREFERENCE_KEY}.${userId}`) === 'true'
  } catch {
    return false
  }
}

export function IntelligentModeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id
  const [preferences, setPreferences] = useState<Record<string, boolean>>({})
  const enabled = userId ? preferences[userId] ?? readPreference(userId) : false

  const setEnabled = useCallback((next: boolean) => {
    if (!userId) return
    setPreferences((current) => ({ ...current, [userId]: next }))
    try {
      localStorage.setItem(`${PREFERENCE_KEY}.${userId}`, String(next))
    } catch {
      // The preference remains available for the current session.
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return
    const accountId = userId
    function handleStorage(event: StorageEvent) {
      if (event.key === `${PREFERENCE_KEY}.${accountId}` || event.key === null) {
        const next = readPreference(accountId)
        setPreferences((current) => ({ ...current, [accountId]: next }))
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [userId])

  const value = useMemo(() => ({ enabled, setEnabled }), [enabled, setEnabled])
  return <IntelligentModeContext.Provider value={value}>{children}</IntelligentModeContext.Provider>
}

export function useIntelligentMode(): IntelligentModeContextValue {
  const context = useContext(IntelligentModeContext)
  if (!context) throw new Error('useIntelligentMode must be used inside IntelligentModeProvider')
  return context
}
