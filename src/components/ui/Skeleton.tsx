export function Skeleton({ className = '' }: { className?: string }) {
  return <span className={`ui-skeleton ${className}`.trim()} aria-hidden="true" />
}

export function TaskListSkeleton() {
  return (
    <div className="task-list-skeleton" aria-label="Loading tasks">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="task-skeleton" key={index}>
          <Skeleton className="skeleton-check" />
          <div className="task-skeleton-lines">
            <Skeleton className="skeleton-line skeleton-line--wide" />
            <Skeleton className="skeleton-line" />
          </div>
        </div>
      ))}
    </div>
  )
}
