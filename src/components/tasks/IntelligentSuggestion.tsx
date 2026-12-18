import { Component, lazy, Suspense, type ReactNode } from 'react'
import type { IntelligentSuggestionProps } from './IntelligentSuggestionContent'

const SuggestionContent = lazy(() => import('./IntelligentSuggestionContent'))

class SuggestionErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed
      ? <p className="intelligence-hint" role="status">Estimates could not load. Refresh the app to try again.</p>
      : this.props.children
  }
}

export function IntelligentSuggestion(props: IntelligentSuggestionProps) {
  return (
    <SuggestionErrorBoundary>
      <Suspense fallback={<p className="intelligence-hint" role="status">Loading estimate…</p>}>
        <SuggestionContent {...props} />
      </Suspense>
    </SuggestionErrorBoundary>
  )
}
