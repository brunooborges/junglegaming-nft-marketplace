import { canonicalJson, sha256Hex } from '@/lib/hash'

/**
 * `bodyHash` canônico do pedido (contracts §5.3): `{ quoteId, wallet, network, collector }` com
 * strings aparadas, `email` em minúsculas e `note` vazia omitida. `connectionId` fica de fora para
 * que reconectar e reenviar recupere o mesmo pedido. Opera sobre o JSON cru: a verificação 3 do servidor
 * (busca da chave, contracts §5.2) acontece antes da validação do corpo (verificação 4).
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function normalizeValue(key: string, value: unknown): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return key === 'email' ? trimmed.toLowerCase() : trimmed
  }
  if (Array.isArray(value)) return value.map((item) => normalizeValue(key, item))
  if (isRecord(value)) return normalizeRecord(value)
  return value
}

function normalizeRecord(source: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(source)) {
    const normalized = normalizeValue(key, value)
    const isEmptyNote = key === 'note' && normalized === ''
    const isNullOptional = key === 'secondaryEnsOrAddress' && normalized === null
    if (normalized !== undefined && !isEmptyNote && !isNullOptional) result[key] = normalized
  }
  return result
}

function walletForHash(wallet: unknown): unknown {
  if (!isRecord(wallet)) return wallet
  if (wallet.kind === 'saved') return wallet.walletId
  return isRecord(wallet.wallet) ? normalizeRecord(wallet.wallet) : wallet.wallet
}

export function bodyHashOf(raw: unknown): Promise<string> {
  const body = isRecord(raw) ? raw : {}
  return sha256Hex(
    canonicalJson({
      quoteId: normalizeValue('quoteId', body.quoteId),
      wallet: walletForHash(body.wallet),
      network: body.network,
      collector: normalizeValue('collector', body.collector),
    }),
  )
}

/** Corpo do pedido na forma guardada no snapshot (strings aparadas, nota vazia omitida). */
export function normalizeCollector(collector: Record<string, unknown>): Record<string, unknown> {
  return normalizeRecord(collector)
}
