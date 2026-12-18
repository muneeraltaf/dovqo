import { useIntelligentMode } from '../../app/providers/IntelligentModeProvider'

export function IntelligentModeSwitch() {
  const { enabled, setEnabled } = useIntelligentMode()

  return (
    <button
      className="intelligence-switch"
      type="button"
      role="switch"
      aria-label="Intelligent mode"
      aria-checked={enabled}
      onClick={() => setEnabled(!enabled)}
    >
      <span className="intelligence-switch-track" aria-hidden="true"><span /></span>
      <span>{enabled ? 'On' : 'Off'}</span>
    </button>
  )
}
