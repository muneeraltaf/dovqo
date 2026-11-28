import { CircleAlert } from 'lucide-react'
import { Button } from './Button'

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="state-block state-block--error" role="alert">
      <div className="state-icon" aria-hidden="true"><CircleAlert size={22} /></div>
      <h3>Something went wrong</h3>
      <p>{message}</p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  )
}
