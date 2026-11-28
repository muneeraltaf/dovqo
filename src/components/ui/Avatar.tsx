export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  return (
    <span className={`ui-avatar ui-avatar--${size}`} title={name} aria-label={name}>
      {initials || '?'}
    </span>
  )
}
