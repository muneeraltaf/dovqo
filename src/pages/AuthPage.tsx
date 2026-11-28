import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, KeyRound, LogIn, Mail, UserRound } from 'lucide-react'
import { useAuth } from '../app/providers/AuthProvider'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'

type Mode = 'login' | 'register' | 'reset-request' | 'reset-confirm'

export function AuthPage() {
  const { login, register, requestReset, resetPassword } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState('')
  const [issuedToken, setIssuedToken] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email, password)
        navigate('/dashboard', { replace: true })
      } else if (mode === 'register') {
        await register(name, email, password)
        navigate('/dashboard', { replace: true })
      } else if (mode === 'reset-request') {
        const result = await requestReset(email)
        if (result.token) {
          setIssuedToken(result.token)
          setNotice('Reset token created. Paste it below with your new password.')
          setMode('reset-confirm')
        } else {
          setNotice('If that email has an account, a reset token has been created.')
        }
      } else {
        await resetPassword(token, password)
        setMode('login')
        setPassword('')
        setToken('')
        setNotice('Password updated. Sign in with your new password.')
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function switchMode(next: Mode) {
    setMode(next)
    setError('')
    setNotice('')
    setIssuedToken(null)
    setPassword('')
  }

  const title =
    mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : mode === 'reset-request' ? 'Reset your password' : 'Choose a new password'

  return (
    <div className="auth-page">
      <section className="auth-intro">
        <div className="auth-brand"><CheckCircle2 size={22} /> dovqo.</div>
        <h1>One place for your work, shared when you want it.</h1>
        <p>
          Keep a private My Tasks list, then collaborate in team workspaces with assignments,
          subtasks, comments, and live updates.
        </p>
        <ul>
          <li>Private personal tasks tied to your account</li>
          <li>Team roles, invitations, and permissions</li>
          <li>Real-time changes across open tabs</li>
        </ul>
        <span className="auth-note">Local/demo mode — accounts and data live in this browser.</span>
      </section>

      <section className="auth-card content-card">
        <h2>{title}</h2>
        <p className="auth-subtitle">
          {mode === 'login' && 'Sign in to continue to your workspaces.'}
          {mode === 'register' && 'Start with your own private task list.'}
          {mode === 'reset-request' && 'We will create a single-use reset token for your account.'}
          {mode === 'reset-confirm' && 'Enter the token and a new password.'}
        </p>

        <form className="auth-form" onSubmit={submit} noValidate>
          {mode === 'register' && (
            <div className="form-field">
              <label htmlFor="auth-name">Name</label>
              <Input id="auth-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" autoComplete="name" />
            </div>
          )}

          {mode !== 'reset-confirm' && (
            <div className="form-field">
              <label htmlFor="auth-email">Email</label>
              <Input id="auth-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" />
            </div>
          )}

          {mode === 'reset-confirm' && (
            <div className="form-field">
              <label htmlFor="auth-token">Reset token</label>
              <Input id="auth-token" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste the token" autoComplete="one-time-code" />
              {issuedToken && <p className="auth-token">Your token: <code>{issuedToken}</code></p>}
            </div>
          )}

          {mode !== 'reset-request' && (
            <div className="form-field">
              <label htmlFor="auth-password">
                {mode === 'reset-confirm' ? 'New password' : 'Password'}
              </label>
              <Input id="auth-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            </div>
          )}

          {error && <p className="field-error" role="alert">{error}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}

          <Button type="submit" variant="primary" disabled={busy}>
            {mode === 'login' ? <LogIn size={16} /> : mode === 'reset-confirm' ? <KeyRound size={16} /> : <Mail size={16} />}
            {busy
              ? 'Working…'
              : mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                  ? 'Create account'
                  : mode === 'reset-request'
                    ? 'Create reset token'
                    : 'Update password'}
          </Button>
        </form>

        <div className="auth-links">
          {mode !== 'login' && <button type="button" onClick={() => switchMode('login')}><UserRound size={14} /> Back to sign in</button>}
          {mode === 'login' && <button type="button" onClick={() => switchMode('register')}>Create an account</button>}
          {mode === 'login' && <button type="button" onClick={() => switchMode('reset-request')}>Forgot password?</button>}
        </div>
      </section>
    </div>
  )
}
