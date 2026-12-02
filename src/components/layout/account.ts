/**
 * Conta exibida no cabeçalho e no menu mobile. O cabeçalho não importa `features/`: quem monta a
 * raiz (que pode) entrega o resumo e a ação de sair. `null`/ausente = visitante.
 */
export interface AccountSummary {
  name: string
  onLogout: () => void
}
