import { createContext, useContext, type ReactNode } from 'react'
import { useAuth } from './AuthProvider'
import { useTasks } from '../../hooks/useTasks'

type TasksContextValue = ReturnType<typeof useTasks>

const TasksContext = createContext<TasksContextValue | null>(null)

export function TasksProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const value = useTasks(user?.id ?? null)
  return <TasksContext.Provider value={value}>{children}</TasksContext.Provider>
}

export function useTaskData(): TasksContextValue {
  const context = useContext(TasksContext)
  if (!context) throw new Error('useTaskData must be used inside TasksProvider')
  return context
}
