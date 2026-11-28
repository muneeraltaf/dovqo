import { vi } from 'vitest'

class MemoryStorage implements Storage {
  private values = new Map<string, string>()

  get length(): number {
    return this.values.size
  }

  clear(): void {
    this.values.clear()
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value))
  }
}

const localStorage = new MemoryStorage()
const sessionStorage = new MemoryStorage()

type EventLike = { type: string; key?: string | null }
type Listener = (event: EventLike) => void

const listeners = new Map<string, Set<Listener>>()

const windowStub = {
  addEventListener: vi.fn((type: string, listener: Listener) => {
    const current = listeners.get(type) ?? new Set<Listener>()
    current.add(listener)
    listeners.set(type, current)
  }),
  removeEventListener: vi.fn((type: string, listener: Listener) => {
    listeners.get(type)?.delete(listener)
  }),
  dispatchEvent: vi.fn((event: EventLike) => {
    listeners.get(event.type)?.forEach((listener) => listener(event))
    return true
  }),
}

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorage,
  configurable: true,
  writable: true,
})

Object.defineProperty(globalThis, 'sessionStorage', {
  value: sessionStorage,
  configurable: true,
  writable: true,
})

vi.stubGlobal('window', windowStub)

/** Simulate a different tab changing a localStorage key. */
export function emitStorageEvent(key: string | null): void {
  windowStub.dispatchEvent({ type: 'storage', key })
}

export function resetStorage(): void {
  localStorage.clear()
  sessionStorage.clear()
}
