type Listener<T> = (value: T) => void

/**
 * Small localStorage-backed collection with same-tab and cross-tab notifications.
 * It is the foundation for the local/demo auth and team stores. A real backend
 * can replace the services built on it without changing UI components.
 */
export class LocalStore<T> {
  private listeners = new Set<Listener<T>>()
  private readonly eventName: string

  constructor(
    private readonly key: string,
    private readonly normalize: (raw: unknown) => T,
    private readonly fallback: T,
  ) {
    this.eventName = `taskflow:store:${key}`
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.handleStorage)
      window.addEventListener(this.eventName, this.handleLocalEvent)
    }
  }

  private handleStorage = (event: StorageEvent) => {
    if (event.key === this.key || event.key === null) this.emit()
  }

  private handleLocalEvent = () => this.emit()

  private emit(): void {
    const value = this.read()
    this.listeners.forEach((listener) => listener(value))
  }

  read(): T {
    try {
      const raw = localStorage.getItem(this.key)
      if (raw === null) return this.fallback
      return this.normalize(JSON.parse(raw))
    } catch {
      return this.fallback
    }
  }

  write(value: T): T {
    try {
      localStorage.setItem(this.key, JSON.stringify(value))
    } catch {
      // Storage may be unavailable; state still works in memory for this session.
    }
    this.emit()
    return value
  }

  subscribe(listener: Listener<T>): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

export function optionalDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return undefined
  return new Date(value).toISOString()
}

export function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}
