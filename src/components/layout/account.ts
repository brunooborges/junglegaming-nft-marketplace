export interface AccountSummary {
  name: string

  avatarUrl?: string | null
  onLogout: () => void
}
