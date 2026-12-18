import { useNavigate } from 'react-router-dom'
import { LogOut, ShieldCheck, Sparkles, UserRound, Users } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { useAuth } from '../app/providers/AuthProvider'
import { useWorkspace } from '../app/providers/WorkspaceProvider'
import { IntelligentModeSwitch } from '../components/tasks/IntelligentModeSwitch'

export function SettingsPage() {
  const { workspace, setWorkspace } = useWorkspace()
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/auth', { replace: true })
  }

  return (
    <div className="page-stack">
      <PageHeader eyebrow="Preferences" title="Settings" description="Adjust how Dovqo works for you." />

      <div className="settings-grid">
        <section className="content-card settings-card">
          <div className="settings-icon"><UserRound size={19} /></div>
          <div>
            <h2>Account</h2>
            <p>{user ? `${user.name} · ${user.email}` : 'Not signed in'}</p>
          </div>
          <Button onClick={handleLogout}><LogOut size={15} /> Sign out</Button>
        </section>

        <section className="content-card settings-card">
          <div className="settings-icon"><Users size={19} /></div>
          <div>
            <h2>Default workspace</h2>
            <p>Where you land when you open the app.</p>
          </div>
          <div className="segmented">
            <button type="button" className={workspace === 'personal' ? 'is-active' : ''} onClick={() => setWorkspace('personal')}>
              Personal
            </button>
            <button type="button" className={workspace === 'team' ? 'is-active' : ''} onClick={() => setWorkspace('team')}>
              Team
            </button>
          </div>
        </section>

        <section className="content-card settings-card">
          <div className="settings-icon"><Sparkles size={19} /></div>
          <div>
            <h2>Intelligent mode</h2>
            <p>See suggested completion dates and estimated deadline shift risk while planning tasks.</p>
          </div>
          <IntelligentModeSwitch />
        </section>

        <section className="content-card settings-card">
          <div className="settings-icon"><ShieldCheck size={19} /></div>
          <div>
            <h2>Data & security</h2>
            <p>
              This build is frontend-only. Accounts, sessions, and workspaces are stored in this browser.
              Password reset tokens are displayed in the app instead of emailed. A self-hosted API is
              required for real server-enforced authorization.
            </p>
          </div>
          <span className="status-pill">Local storage</span>
        </section>
      </div>
    </div>
  )
}
