import { useState, type FormEvent, type ReactNode } from 'react'
import { Users } from 'lucide-react'
import { useAuth } from '../../app/providers/AuthProvider'
import { useTeam } from '../../app/providers/TeamProvider'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Textarea } from '../ui/Textarea'

export function TeamGate({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const team = useTeam()

  if (!auth.user) return null
  if (team.currentTeam) return <>{children}</>

  return (
    <div className="page-stack">
      <section className="content-card team-onboarding">
        <div className="settings-icon"><Users size={20} /></div>
        <h2>{team.teams.length === 0 ? 'Create your first team workspace' : 'Select a workspace'}</h2>
        <p>
          {team.teams.length === 0
            ? 'You will be the owner. Invite registered teammates after creating it.'
            : 'Choose a workspace from the sidebar to continue.'}
        </p>
        {team.teams.length > 0 ? (
          <div className="team-choice-list">
            {team.teams.map((item) => (
              <button key={item.id} type="button" onClick={() => team.setCurrentTeamId(item.id)}>{item.name}</button>
            ))}
          </div>
        ) : (
          <CreateTeamForm />
        )}
      </section>
    </div>
  )
}

function CreateTeamForm() {
  const team = useTeam()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    try {
      team.createTeam(name, description)
      setName('')
      setDescription('')
      setError('')
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the workspace.')
    }
  }

  return (
    <form className="team-create-form" onSubmit={submit}>
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Team name" maxLength={80} aria-label="Team name" />
      <Textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is this team working on?" rows={2} aria-label="Team description" />
      {error && <p className="field-error">{error}</p>}
      <Button type="submit" variant="primary">Create workspace</Button>
    </form>
  )
}
