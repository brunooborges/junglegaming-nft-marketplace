import type { AuthOutcome } from '../session-manager'

export type AuthMode = 'login' | 'register'

export interface AuthViewProps {
  mode: AuthMode
  /** `redirect` já saneado; as trocas Entrar ↔ Criar conta o mantêm (e descartam `reason`). */
  redirect?: string | undefined
  reason?: 'expired' | undefined
  onClose: () => void
  onSuccess: (outcome: AuthOutcome) => void
}

export const AUTH_COPY = {
  login: {
    subtitle: 'Entre para gerenciar sua carteira, coleção e perfil de criador.',
    dialogTitle: 'Entrar na sua conta',
  },
  register: {
    subtitle: 'Crie seu perfil de colecionador e conecte uma carteira quando quiser.',
    dialogTitle: 'Criar conta',
  },
} as const
