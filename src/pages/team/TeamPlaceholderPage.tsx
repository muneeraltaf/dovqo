import type { ReactNode } from 'react'
import { PageHeader } from '../../components/layout/PageHeader'
import { EmptyState } from '../../components/ui/EmptyState'

export function TeamPlaceholderPage({
  title,
  description,
  icon,
  message,
}: {
  title: string
  description: string
  icon: ReactNode
  message: string
}) {
  return (
    <div className="page-stack">
      <PageHeader eyebrow="Team Workspace" title={title} description={description} />
      <section className="content-card">
        <EmptyState icon={icon} title="Coming in the collaboration phase" description={message} />
      </section>
    </div>
  )
}
