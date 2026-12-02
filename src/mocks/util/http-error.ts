import type { ErrorCode, FieldErrors } from '@/contracts'

/** Mensagens pt-BR exibíveis, por código (a UI decide pelo `code`, nunca pelo texto). */
const MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Dados inválidos. Revise os campos informados.',
  INVALID_QUERY: 'Parâmetros de busca inválidos.',
  COUPON_INVALID: 'Cupom inválido.',
  COUPON_EXPIRED: 'Este cupom expirou.',
  COUPON_MIN_SUBTOTAL: 'O subtotal não atinge o mínimo deste cupom.',
  IDEMPOTENCY_KEY_MISSING: 'Cabeçalho Idempotency-Key ausente.',
  IDEMPOTENCY_KEY_INVALID: 'Idempotency-Key deve ser um UUID v4.',
  QUOTE_PARAMS_MISMATCH: 'A carteira ou a rede não correspondem à cotação.',
  AVATAR_TYPE: 'Envie uma imagem PNG, JPEG ou WebP.',
  AVATAR_TOO_LARGE: 'A imagem deve ter no máximo 2 MB.',
  INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
  UNAUTHENTICATED: 'Faça login para continuar.',
  SESSION_EXPIRED: 'Sua sessão expirou. Entre novamente.',
  FORBIDDEN: 'Você não tem permissão para acessar este recurso.',
  ORDER_FORBIDDEN: 'Você não tem permissão para acessar este pedido.',
  WALLET_FORBIDDEN: 'Você não tem permissão para usar esta carteira.',
  QUOTE_FORBIDDEN: 'Você não tem permissão para usar esta cotação.',
  NOT_FOUND: 'Recurso não encontrado.',
  NFT_NOT_FOUND: 'NFT não encontrado.',
  EDITION_NOT_FOUND: 'Edição não encontrada.',
  CART_ITEM_NOT_FOUND: 'Item do carrinho não encontrado.',
  ORDER_NOT_FOUND: 'Pedido não encontrado.',
  QUOTE_NOT_FOUND: 'Cotação não encontrada.',
  WALLET_NOT_FOUND: 'Carteira não encontrada.',
  CONNECTION_NOT_FOUND: 'Conexão de carteira não encontrada.',
  EMAIL_TAKEN: 'Este e-mail já está em uso.',
  USERNAME_TAKEN: 'Este nome de usuário já está em uso.',
  OUT_OF_STOCK: 'Edição esgotada.',
  QUANTITY_EXCEEDS_AVAILABLE: 'Quantidade acima do disponível.',
  EDITION_UNAVAILABLE: 'Esta edição não está disponível.',
  CART_ITEM_LOCKED: 'Este item está em processamento em um pedido.',
  IDEMPOTENCY_KEY_REUSED: 'Esta chave de idempotência já foi usada com outro conteúdo.',
  QUOTE_STALE: 'A cotação mudou. Revise os valores.',
  QUOTE_EXPIRED: 'A cotação expirou. Gere uma nova.',
  QUOTE_NOT_PURCHASABLE: 'A cotação tem pendências que impedem a compra.',
  CHAIN_MISMATCH: 'A rede da carteira não corresponde à dos itens.',
  WALLET_REJECTED: 'A conexão da carteira foi recusada.',
  WALLET_DISCONNECTED: 'A carteira foi desconectada. Reconecte para continuar.',
  WALLET_ROLE_TAKEN: 'Este tipo de carteira já está cadastrado.',
  WALLET_ADDRESS_DUPLICATE: 'Este endereço já está em uso na outra carteira.',
  PRIMARY_WALLET_REQUIRED: 'Cadastre a carteira principal primeiro.',
  ORDER_NOT_PENDING: 'O pedido já foi finalizado.',
  INTERNAL_ERROR: 'Erro interno inesperado.',
  SERVICE_UNAVAILABLE: 'Serviço temporariamente indisponível.',
}

export interface MockHttpErrorInit {
  details?: Record<string, unknown>
  fieldErrors?: FieldErrors
  retryAfterMs?: number
  message?: string
}

/** Erro de domínio do servidor mock; o wrapper de rota o converte no envelope do contrato (§2). */
export class MockHttpError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly details: Record<string, unknown> | undefined
  readonly fieldErrors: FieldErrors | undefined
  readonly retryAfterMs: number | undefined

  constructor(status: number, code: ErrorCode, init: MockHttpErrorInit = {}) {
    super(init.message ?? MESSAGES[code])
    this.name = 'MockHttpError'
    this.status = status
    this.code = code
    this.details = init.details
    this.fieldErrors = init.fieldErrors
    this.retryAfterMs = init.retryAfterMs
  }
}

/** Envelope `{ error }` do contrato. */
export function errorBody(error: MockHttpError, requestId: string): { error: object } {
  return {
    error: {
      code: error.code,
      message: error.message,
      status: error.status,
      requestId,
      ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
      ...(error.details ? { details: error.details } : {}),
      ...(error.retryAfterMs === undefined ? {} : { retryAfterMs: error.retryAfterMs }),
    },
  }
}

/** Atalhos usados em todos os handlers. */
export const httpError = {
  badRequest: (code: ErrorCode, init?: MockHttpErrorInit) => new MockHttpError(400, code, init),
  unauthorized: (code: ErrorCode = 'UNAUTHENTICATED') => new MockHttpError(401, code),
  forbidden: (code: ErrorCode = 'FORBIDDEN') => new MockHttpError(403, code),
  notFound: (code: ErrorCode = 'NOT_FOUND') => new MockHttpError(404, code),
  conflict: (code: ErrorCode, init?: MockHttpErrorInit) => new MockHttpError(409, code, init),
}
