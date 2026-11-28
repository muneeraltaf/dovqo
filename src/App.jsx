import { useEffect, useMemo, useRef, useState } from 'react'

const TASKS_KEY = 'todo-app.tasks.v1'
const THEME_KEY = 'todo-app.theme.v1'
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Done' },
]

function loadTasks() {
  try {
    const stored = JSON.parse(localStorage.getItem(TASKS_KEY))
    if (!Array.isArray(stored)) return []
    return stored
      .filter((task) => task && typeof task.text === 'string')
      .map((task) => ({
        id: String(task.id ?? crypto.randomUUID()),
        text: task.text,
        completed: Boolean(task.completed),
        createdAt: Number(task.createdAt) || Date.now(),
      }))
  } catch {
    return []
  }
}

function loadTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // Fall back to the system preference below.
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function newId() {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 15.5A8.5 8.5 0 0 1 8.5 4a8.5 8.5 0 1 0 11.5 11.5Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m4 20 4.5-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.5 16 4 20Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M9 7V5h6v2m3 0-1 13H7L6 7m4 4v6m4-6v6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function EditableTask({ text, onSave, onCancel }) {
  const [draft, setDraft] = useState(text)
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault()
      onSave(draft)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  return (
    <input
      ref={inputRef}
      className="task-edit"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={() => onSave(draft)}
      aria-label="Edit task"
    />
  )
}

export default function App() {
  const [tasks, setTasks] = useState(loadTasks)
  const [filter, setFilter] = useState('all')
  const [theme, setTheme] = useState(loadTheme)
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState(null)

  useEffect(() => {
    try {
      localStorage.setItem(TASKS_KEY, JSON.stringify(tasks))
    } catch {
      // Storage can be unavailable (private mode); the app still works in memory.
    }
  }, [tasks])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Ignore storage failures.
    }
  }, [theme])

  const activeCount = useMemo(() => tasks.filter((task) => !task.completed).length, [tasks])
  const completedCount = tasks.length - activeCount
  const visibleTasks = useMemo(
    () =>
      tasks.filter((task) =>
        filter === 'all' ? true : filter === 'active' ? !task.completed : task.completed,
      ),
    [tasks, filter],
  )

  function addTask(event) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    setTasks((current) => [
      { id: newId(), text, completed: false, createdAt: Date.now() },
      ...current,
    ])
    setDraft('')
  }

  function toggleTask(id) {
    setTasks((current) =>
      current.map((task) => (task.id === id ? { ...task, completed: !task.completed } : task)),
    )
  }

  function deleteTask(id) {
    setTasks((current) => current.filter((task) => task.id !== id))
    if (editingId === id) setEditingId(null)
  }

  function saveTask(id, text) {
    const trimmed = text.trim()
    if (trimmed) {
      setTasks((current) =>
        current.map((task) => (task.id === id ? { ...task, text: trimmed } : task)),
      )
    }
    setEditingId(null)
  }

  function clearCompleted() {
    setTasks((current) => current.filter((task) => !task.completed))
  }

  const today = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date())

  return (
    <div className="page">
      <div className="glow glow--one" aria-hidden="true" />
      <div className="glow glow--two" aria-hidden="true" />

      <main className="shell">
        <header className="topbar">
          <div className="brand">
            <span className="brand-mark"><CheckIcon /></span>
            <span>todo.</span>
          </div>
          <button
            className="theme-toggle"
            type="button"
            onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </header>

        <section className="hero">
          <p className="eyebrow">{today}</p>
          <h1>Make today count.</h1>
          <p className="hero-copy">A little progress every day adds up. What's on your list?</p>
        </section>

        <section className="card" aria-label="Task list">
          <form className="composer" onSubmit={addTask}>
            <span className="composer-plus" aria-hidden="true"><PlusIcon /></span>
            <input
              className="composer-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Add a task and press Enter"
              aria-label="New task"
              maxLength={200}
            />
            <button className="add-button" type="submit" disabled={!draft.trim()}>
              Add <span aria-hidden="true">↵</span>
            </button>
          </form>

          <div className="toolbar">
            <div className="filters" role="tablist" aria-label="Filter tasks">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === item.id}
                  className={`filter ${filter === item.id ? 'filter--active' : ''}`}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {completedCount > 0 && (
              <button className="clear-button" type="button" onClick={clearCompleted}>
                Clear done ({completedCount})
              </button>
            )}
          </div>

          {visibleTasks.length > 0 ? (
            <ul className="task-list">
              {visibleTasks.map((task) => (
                <li key={task.id} className={`task ${task.completed ? 'task--done' : ''}`}>
                  <label className="check-wrap">
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => toggleTask(task.id)}
                      aria-label={`Mark "${task.text}" as ${task.completed ? 'active' : 'done'}`}
                    />
                    <span className="check-box"><CheckIcon /></span>
                  </label>

                  {editingId === task.id ? (
                    <EditableTask
                      text={task.text}
                      onSave={(text) => saveTask(task.id, text)}
                      onCancel={() => setEditingId(null)}
                    />
                  ) : (
                    <span className="task-text" onDoubleClick={() => setEditingId(task.id)}>
                      {task.text}
                    </span>
                  )}

                  <div className="task-actions">
                    {editingId !== task.id && (
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => setEditingId(task.id)}
                        aria-label={`Edit "${task.text}"`}
                        title="Edit task"
                      >
                        <PencilIcon />
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button icon-button--danger"
                      onClick={() => deleteTask(task.id)}
                      aria-label={`Delete "${task.text}"`}
                      title="Delete task"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              <div className="empty-icon" aria-hidden="true"><CheckIcon /></div>
              <p className="empty-title">
                {filter === 'all'
                  ? tasks.length === 0
                    ? 'Your list is ready'
                    : 'Nothing here'
                  : filter === 'active'
                    ? 'All caught up!'
                    : 'No completed tasks yet'}
              </p>
              <p className="empty-copy">
                {filter === 'all' && tasks.length === 0
                  ? 'Add your first task above to get started.'
                  : filter === 'active' && tasks.length > 0
                    ? 'Every task is done. Nice work.'
                    : 'Tasks you finish will show up here.'}
              </p>
            </div>
          )}

          <footer className="card-footer">
            <span>
              <strong>{activeCount}</strong> {activeCount === 1 ? 'task' : 'tasks'} remaining
            </span>
            <span className="hint">Double-click a task to edit it</span>
          </footer>
        </section>

        <p className="footnote">Your list is saved automatically on this device.</p>
      </main>
    </div>
  )
}
