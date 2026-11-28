import { LocalStorageAdapter } from './LocalStorageAdapter'
import type { TaskStorage } from './StorageAdapter'

// Swap this implementation for an API-backed adapter when the self-hosted
// server is introduced. No UI or hook needs to change.
export const taskStorage: TaskStorage = new LocalStorageAdapter()

export type { TaskStorage } from './StorageAdapter'
