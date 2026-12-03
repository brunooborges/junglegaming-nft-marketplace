export function getDomain(hostname: string): string | null {
  const labels = hostname.split('.').filter((label) => label.length > 0)
  if (labels.length === 0) return null
  return labels.length <= 2 ? labels.join('.') : labels.slice(-2).join('.')
}
