# Contratos REST e de eventos — Kurio NFT Marketplace

Fonte única dos contratos de transporte. Os schemas Zod em `src/contracts/` implementam **exatamente**
este documento e são consumidos pelo cliente (Axios → Zod → Query) **e** pelos handlers MSW.
Qualquer divergência é bug; altere doc e schema no mesmo commit.

As decisões de produto que afetam o contrato (rede única por pedido, campos obrigatórios da carteira,
carteira avulsa, estoque reservado no pedido) estão descritas nas seções abaixo e em
[`ARCHITECTURE.md` §17](../ARCHITECTURE.md#17-decisões-de-ux).

## 1. Convenções

| Item            | Regra                                                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base URL        | `VITE_API_BASE_URL` (padrão `/api`). Todos os caminhos abaixo são relativos a ela.                                                                                                                                  |
| Formato         | JSON UTF-8. Única exceção: upload de avatar (`multipart/form-data`).                                                                                                                                                |
| Datas           | ISO-8601 UTC com milissegundos e `Z` (`2026-06-01T12:00:00.000Z`).                                                                                                                                                  |
| IDs             | Strings opacas com prefixo (`usr_`, `nft_`, `ci_`, `qt_`, `ord_`, `wal_`, `wc_`, `cart_`). O cliente nunca interpreta IDs. Edição: `<nftId>-1of1`, `-1of10`, `-1of50`, `-open`.                                     |
| Dinheiro        | `DecimalString` em ETH: `^(0\|[1-9]\d*)(\.\d{1,18})?$`. Nunca `number`. Aritmética em `bigint` wei (18 casas) via `src/lib/money.ts`, inclusive no mock. Desconto e taxa: arredondamento para baixo (floor) no wei. |
| Quantidades     | Inteiros `1..99`.                                                                                                                                                                                                   |
| Versão          | `NFT`, `Cart`, `Order` e `WalletConnection` têm `version: number` (inteiro ≥ 1; carrinho inexistente = 0), incrementado a cada mudança. **O mesmo contador** aparece em REST e nos eventos.                         |
| Paginação       | `Page<T> = { items: T[]; page; pageSize; total; totalPages }`.                                                                                                                                                      |
| Ordem de arrays | Sempre determinística (desempate por `id`).                                                                                                                                                                         |
| Mensagens       | `message` em pt-BR, exibível. A UI decide pelo `code`, nunca pelo texto.                                                                                                                                            |
| Sucesso         | Recurso no corpo, sem envelope; erro sempre com o envelope de erro (§2).                                                                                                                                            |

### Cabeçalhos

| Cabeçalho                       | Direção | Uso                                                                                                          |
| ------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| `Authorization: Bearer <token>` | req     | Sessão autenticada.                                                                                          |
| `X-Guest-Id: <uuid v4>`         | req     | Dono do carrinho visitante em `/cart*` e `/quotes`. Ignorado se houver Bearer válido (exceto `/cart/merge`). |
| `Idempotency-Key: <uuid v4>`    | req     | Obrigatório em `POST /orders`.                                                                               |
| `X-Request-Id: <uuid v4>`       | req/res | Gerado pelo cliente por requisição; ecoado na resposta e em `error.requestId`.                               |
| `Idempotent-Replayed: true`     | res     | Resposta de `POST /orders` recuperada pela chave.                                                            |
| `Retry-After: <segundos>`       | res     | Em 503 (espelha `retryAfterMs`).                                                                             |

### Legenda de autenticação

| Código | Significado                                                                                                                  |
| ------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `—`    | Público. Bearer, se enviado, é ignorado.                                                                                     |
| `A`    | Bearer obrigatório. Sem token ou token desconhecido → 401 `UNAUTHENTICATED`; expirado → 401 `SESSION_EXPIRED`.               |
| `G`    | Bearer **ou** `X-Guest-Id`. Bearer presente porém inválido/expirado → **401** (nunca há fallback silencioso para visitante). |
| `M`    | Controle do mock (`/__mock/*`), só existe com `VITE_ENABLE_MOCKS=true`.                                                      |

## 2. Envelope de erro e catálogo de códigos

```ts
type ApiErrorBody = {
  error: {
    code: ErrorCode
    message: string // pt-BR
    status: number // = HTTP status
    requestId: string
    fieldErrors?: Record<string, FieldError[]> // chave = caminho com ponto: "email", "collector.ensName"
    details?: Record<string, unknown> // tipado por código (tabela abaixo)
    retryAfterMs?: number // obrigatório em 503
  }
}
type FieldError = {
  code: FieldErrorCode
  message: string
  params?: Record<string, string | number>
}
```

Códigos só do cliente (gerados pelo interceptor Axios, mesmo shape em `ApiError`): `NETWORK_ERROR`,
`TIMEOUT` (Axios `timeout` 10 000 ms), `ABORTED` (AbortSignal; nunca exibido), `SCHEMA_MISMATCH`
(resposta 2xx que falhou no Zod; tratada como erro, nunca `any`) e `UNKNOWN_ERROR` (resposta de erro fora
deste contrato: corpo não-JSON, proxy ou código desconhecido; o status HTTP é mantido em `ApiError.status`).

| Código                                                                              | HTTP | Significado                                           | Tratamento na UI                                                             |
| ----------------------------------------------------------------------------------- | ---- | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| `VALIDATION_ERROR`                                                                  | 400  | Corpo inválido; `fieldErrors` preenchido              | Erro por campo (`aria-describedby`), foco no 1º campo inválido               |
| `INVALID_QUERY`                                                                     | 400  | Parâmetro de catálogo inválido                        | Não deveria ocorrer (URL saneada); estado de erro + "Limpar filtros"         |
| `COUPON_INVALID`                                                                    | 400  | Cupom inexistente                                     | Erro no campo do cupom                                                       |
| `COUPON_EXPIRED`                                                                    | 400  | Cupom expirado                                        | Erro no campo do cupom                                                       |
| `COUPON_MIN_SUBTOTAL`                                                               | 400  | `details.minSubtotal` não atingido                    | Erro no campo com o mínimo formatado                                         |
| `IDEMPOTENCY_KEY_MISSING` / `IDEMPOTENCY_KEY_INVALID`                               | 400  | Cabeçalho ausente / não-uuid                          | Bug de cliente: erro genérico, sem retry                                     |
| `QUOTE_PARAMS_MISMATCH`                                                             | 400  | carteira (`walletKey`)/`network` do pedido ≠ cotação  | Re-cotar e voltar à revisão                                                  |
| `AVATAR_TYPE` / `AVATAR_TOO_LARGE`                                                  | 400  | Avatar fora de png/jpeg/webp ou > 2 MB                | Erro no campo avatar                                                         |
| `INVALID_CREDENTIALS`                                                               | 401  | Login falhou                                          | Erro no formulário. **Não** dispara fluxo de expiração                       |
| `UNAUTHENTICATED`                                                                   | 401  | Sem token / token desconhecido                        | Se a requisição levava token: fluxo de expiração; senão redireciona ao login |
| `SESSION_EXPIRED`                                                                   | 401  | Token expirado                                        | Fluxo de expiração (ARCHITECTURE §8)                                         |
| `FORBIDDEN`                                                                         | 403  | Acesso negado genérico                                | Tela "Sem permissão"                                                         |
| `ORDER_FORBIDDEN` / `WALLET_FORBIDDEN` / `QUOTE_FORBIDDEN`                          | 403  | Recurso pertence a outro usuário                      | Tela "Sem permissão" (sem vazar dados)                                       |
| `NOT_FOUND`                                                                         | 404  | Rota da API desconhecida                              | Erro genérico                                                                |
| `NFT_NOT_FOUND` / `EDITION_NOT_FOUND`                                               | 404  | NFT/edição inexistente                                | Página "NFT não encontrado" / toast                                          |
| `CART_ITEM_NOT_FOUND`                                                               | 404  | Linha removida                                        | Refetch do carrinho, toast discreto                                          |
| `ORDER_NOT_FOUND` / `QUOTE_NOT_FOUND` / `WALLET_NOT_FOUND` / `CONNECTION_NOT_FOUND` | 404  | Recurso inexistente                                   | Página 404 ou re-cotar/reconectar conforme fluxo                             |
| `EMAIL_TAKEN` / `USERNAME_TAKEN`                                                    | 409  | Conflito de cadastro/perfil (também em `fieldErrors`) | Erro no campo                                                                |
| `OUT_OF_STOCK`                                                                      | 409  | Edição esgotada                                       | Desabilita compra, mensagem na edição                                        |
| `QUANTITY_EXCEEDS_AVAILABLE`                                                        | 409  | `details: { available, maxPerOrder, inCart }`         | Ajusta limite do stepper, mensagem                                           |
| `EDITION_UNAVAILABLE`                                                               | 409  | Edição não ofertada/pausada                           | Chip desabilitado com motivo                                                 |
| `CART_ITEM_LOCKED`                                                                  | 409  | Linha faz parte de pedido pendente                    | Mensagem "Em processamento"                                                  |
| `IDEMPOTENCY_KEY_REUSED`                                                            | 409  | Mesma chave com corpo diferente                       | Nova revisão (nova chave), exige confirmação                                 |
| `QUOTE_STALE`                                                                       | 409  | `details: { quote: Quote; changes: QuoteChange[] }`   | Mostra diferenças, exige nova confirmação                                    |
| `QUOTE_EXPIRED`                                                                     | 409  | Cotação passou de `expiresAt`                         | Re-cotar e exigir nova confirmação                                           |
| `QUOTE_NOT_PURCHASABLE`                                                             | 409  | `details: { issues: QuoteIssue[] }`                   | Exibe pendências bloqueantes                                                 |
| `CHAIN_MISMATCH`                                                                    | 409  | `details: { network, walletNetwork, itemIds }`        | Aviso de rede incompatível                                                   |
| `WALLET_REJECTED`                                                                   | 409  | Usuário recusou conexão (simulada)                    | Mensagem + "Tentar conectar novamente"                                       |
| `WALLET_DISCONNECTED`                                                               | 409  | Conexão caiu                                          | Reconectar e reenviar (mesma chave)                                          |
| `WALLET_ROLE_TAKEN`                                                                 | 409  | Slot principal/secundária já ocupado                  | Erro no formulário                                                           |
| `WALLET_ADDRESS_DUPLICATE`                                                          | 409  | Endereço igual ao do outro slot                       | Erro no campo `address`                                                      |
| `PRIMARY_WALLET_REQUIRED`                                                           | 409  | Secundária sem principal                              | Mensagem com link para principal                                             |
| `ORDER_NOT_PENDING`                                                                 | 409  | Liquidação (MOCK-5) de pedido já terminal             | Só no controle do mock; nunca exibido ao usuário                             |
| `INTERNAL_ERROR`                                                                    | 500  | Falha inesperada                                      | Estado de erro + "Tentar novamente"                                          |
| `SERVICE_UNAVAILABLE`                                                               | 503  | Falha transitória, `retryAfterMs`                     | Retry automático (queries), depois erro + "Tentar novamente"                 |

`FieldErrorCode`: `REQUIRED`, `INVALID_FORMAT`, `TOO_SHORT`, `TOO_LONG`, `OUT_OF_RANGE`,
`WEAK_PASSWORD`, `PASSWORDS_DO_NOT_MATCH` (só cliente), `SAME_AS_CURRENT`, `INVALID_CURRENT_PASSWORD`,
`EMAIL_TAKEN`, `USERNAME_TAKEN`, `ENS_INVALID`, `ADDRESS_INVALID`, `REFERRAL_CODE_INVALID`,
`MISMATCH_WITH_QUOTE`.

## 3. Tipos de domínio

```ts
type DecimalString = string // ver §1
type Network = 'ethereum' | 'polygon' | 'solana' // = chain do NFT
type CollectionSlug =
  | 'arte-digital'
  | 'fotografia'
  | 'musica'
  | 'arte-3d'
  | 'colecionaveis'
  | 'generativo'
  | 'jogos'
  | 'assinaturas'
  | 'utilidade'
type ImageRef = { src: string; alt: string; width: number; height: number } // src local (/images/...)

// ---- Catálogo / NFT
type EditionLabel = '1/1' | '1/10' | '1/50' | 'ABERTA'
type EditionStatus = 'available' | 'sold_out' | 'unavailable'
type Edition = {
  id: string
  nftId: string
  label: EditionLabel
  price: DecimalString | null // null só quando status = 'unavailable'
  supply: number
  available: number // available = supply − vendidos − reservados
  maxPerOrder: number // 1/1→1, 1/10→5, 1/50→10, ABERTA→20
  status: EditionStatus
  unavailableReason: 'NOT_OFFERED' | 'PAUSED' | null
}
type NftStatus = 'available' | 'sold_out'
type NftSummary = {
  id: string
  name: string
  creator: { name: string; handle: string }
  collection: { slug: CollectionSlug; name: string }
  chain: Network
  image: ImageRef
  price: DecimalString // menor preço entre edições 'available'; se nenhuma, menor preço não-nulo
  currency: 'ETH'
  status: NftStatus
  totalAvailable: number
  isNew: boolean
  trendingScore: number
  listedAt: string
  version: number
}
type NftDetail = NftSummary & {
  description: string
  images: ImageRef[] // galeria, images[0] = image
  tokenId: string
  contractAddress: string
  attributes: { trait: string; value: string }[]
  rating: { average: number; count: number } // display-only
  editions: Edition[] // sempre as 4 edições, na ordem 1/1, 1/10, 1/50, ABERTA
}
// Cache público de NFT nunca contém dado de usuário (sem isFavorite).

type CatalogFacets = {
  collections: { slug: CollectionSlug; name: string; count: number }[] // contagens globais estáticas
  chains: { id: Network; name: string; count: number }[]
  priceRange: { min: DecimalString; max: DecimalString } // '0.02' .. '12.30'
}
type Highlights = { featured: NftSummary | null; items: NftSummary[] } // items: até 8; featured = null no cenário `catalog-empty`

// ---- Conta
type User = {
  id: string
  email: string
  displayName: string
  username: string
  avatarUrl: string | null
}
type Session = { token: string; userId: string; issuedAt: string; expiresAt: string }
type AuthResponse = { user: User; session: Session }
type Profile = {
  userId: string
  displayName: string
  username: string
  email: string
  ensName: string
  walletNickname: string
  avatarUrl: string | null
  updatedAt: string
}
type Favorites = { nftIds: string[] } // mais recente primeiro

// ---- Carrinho
type CartIssueCode =
  'PRICE_CHANGED' | 'OUT_OF_STOCK' | 'QUANTITY_EXCEEDS_AVAILABLE' | 'EDITION_UNAVAILABLE'
type CartIssue = {
  code: CartIssueCode
  message: string
  details?: { from?: DecimalString; to?: DecimalString; available?: number }
}
type CartItem = {
  id: string
  nftId: string
  editionId: string
  quantity: number
  nft: { name: string; image: ImageRef; chain: Network; collectionName: string; version: number }
  edition: { label: EditionLabel; maxPerOrder: number }
  unitPrice: DecimalString | null // preço atual da edição
  priceAtAdd: DecimalString // preço no momento da inclusão
  available: number // estoque atual da edição
  lockedByOrderId: string | null // linha em pedido pendente → não editável
  issues: CartIssue[] // calculadas no servidor a cada leitura; linhas travadas não geram issues
  addedAt: string
}
type Cart = {
  id: string
  owner: { type: 'user' | 'guest'; id: string }
  items: CartItem[] // ordem: addedAt asc
  couponCode: string | null
  itemCount: number // soma das quantidades
  version: number
  updatedAt: string
}
type MergeResult = {
  cart: Cart
  adjustments: {
    itemId: string
    requested: number
    applied: number
    reason: 'CLAMPED_TO_STOCK' | 'CLAMPED_TO_MAX_PER_ORDER' | 'OUT_OF_STOCK'
  }[]
}

// ---- Cotação
type QuoteIssueCode =
  | 'PRICE_CHANGED'
  | 'OUT_OF_STOCK'
  | 'QUANTITY_EXCEEDS_AVAILABLE'
  | 'EDITION_UNAVAILABLE'
  | 'CHAIN_MISMATCH'
  | 'COUPON_EXPIRED'
  | 'COUPON_MIN_SUBTOTAL'
  | 'EMPTY_CART'
  | 'WALLET_REQUIRED'
type QuoteIssue = {
  code: QuoteIssueCode
  severity: 'blocking' | 'warning' | 'info'
  itemId: string | null
  target?: 'line' | 'wallet' | 'cart' // só para CHAIN_MISMATCH
  message: string
  details?: Record<string, unknown>
}
type QuoteLine = {
  itemId: string
  nftId: string
  editionId: string
  nftVersion: number
  name: string
  editionLabel: EditionLabel
  image: ImageRef
  chain: Network
  quantity: number
  unitPrice: DecimalString
  lineTotal: DecimalString
  available: number
  issues: QuoteIssue[]
}
type Quote = {
  id: string
  ownerKey: string // 'user:<id>' | 'guest:<id>'
  cartVersion: number
  network: Network | null
  walletId: string | null
  walletKey: string | null // walletKey: walletId (saved) ou 'oneoff:<network>:<address>'
  lines: QuoteLine[] // só linhas não travadas
  subtotal: DecimalString
  discount: DecimalString
  networkFee: DecimalString
  total: DecimalString
  coupon: {
    code: string
    status: 'applied' | 'expired' | 'min_subtotal_not_met'
    kind: 'percent' | 'fixed'
    value: string
  } | null
  issues: QuoteIssue[] // nível cotação (EMPTY_CART, CHAIN_MISMATCH cart/wallet, COUPON_*, WALLET_REQUIRED)
  isPurchasable: boolean // walletKey ≠ null && network ≠ null && nenhuma issue 'blocking' (linha ou cotação)
  createdAt: string
  expiresAt: string // TTL 5 min (relógio do mock)
  hash: string // SHA-256 do conteúdo econômico (§5.3)
}
type QuoteChange = {
  itemId: string | null
  field:
    | 'unitPrice'
    | 'available'
    | 'status'
    | 'quantity'
    | 'networkFee'
    | 'discount'
    | 'coupon'
    | 'cart'
  from: string | number | null
  to: string | number | null
}

// ---- Carteiras e conexão simulada
type WalletType = 'metamask' | 'walletconnect' | 'coinbase'
type WalletFields = {
  displayName: string
  nickname: string
  network: Network
  profileName: string
  address: string
  secondaryEnsOrAddress?: string | null // opcional: nas respostas vem como string | null; em requisições pode ser omitido ou null
  walletType: WalletType
  referralCode: string
  email: string
  ensName: string // ambos obrigatórios
}
type Wallet = WalletFields & {
  id: string
  role: 'primary' | 'secondary'
  sameAsPrimary: boolean // só secundária; quando true os campos espelham a principal na leitura
  createdAt: string
  updatedAt: string
}
type WalletList = { items: Wallet[] } // 0..2, principal primeiro
type WalletConnection = {
  id: string
  walletId: string | null
  walletKey: string
  address: string
  network: Network // network = network da carteira (saved ou oneOff)
  status: 'connected' | 'disconnected'
  disconnectReason: 'user' | 'provider' | 'timeout' | null
  connectedAt: string
  disconnectedAt: string | null
  version: number
}

// ---- Pedidos
// Carteira cadastrada (campos travados) ou avulsa ("Usar outra carteira?" ou usuário sem carteira)
type WalletSelection =
  { kind: 'saved'; walletId: string } | { kind: 'oneOff'; wallet: WalletFields } // validada como WAL-2; não é salva; vale só para este pedido
type Collector = {
  // campos do coletor; campos de carteira vêm de WalletSelection
  displayName: string
  username: string
  profileName: string
  email: string
  ensName: string
  referralCode: string
  note?: string
}
type OrderStatus = 'pending' | 'confirmed' | 'declined' // confirmed/declined são terminais
type DeclineReason = 'insufficient_funds' | 'signature_rejected' | 'risk_declined'
type OrderItem = {
  // snapshot imutável
  cartItemId: string
  nftId: string
  editionId: string
  name: string
  editionLabel: EditionLabel
  image: ImageRef
  chain: Network
  quantity: number
  unitPrice: DecimalString
  lineTotal: DecimalString
}
type Receipt = { txHash: string; explorerPath: string; blockNumber: number; confirmedAt: string }
//   txHash: '0x' + 64 hex determinístico (SHA-256 do orderId); explorerPath: '/explorer/tx/<txHash>' (o app não tem essa rota: o hash é texto no recibo)
type Order = {
  id: string
  userId: string
  status: OrderStatus
  version: number // 1 pending, 2 terminal
  quoteId: string
  network: Network
  wallet: {
    id: string
    role: 'primary' | 'secondary'
    nickname: string
    address: string
    walletType: WalletType
  }
  collector: Collector
  items: OrderItem[]
  subtotal: DecimalString
  discount: DecimalString
  networkFee: DecimalString
  total: DecimalString
  coupon: { code: string; discount: DecimalString } | null
  createdAt: string
  updatedAt: string
  settledAt: string | null
  declineReason: DeclineReason | null
  receipt: Receipt | null // não-nulo se e somente se status = 'confirmed'
}
```

### Regras de validação de formulário (cliente e servidor)

| Campo (label Figma)        | Campo                         | Regra                                                                                                                                         |
| -------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Nome de exibição           | `displayName`                 | 2–50 caracteres após trim                                                                                                                     |
| Nome de usuário            | `username`                    | `^[a-z0-9_.]{3,30}$`                                                                                                                          |
| Nome do perfil             | `profileName`                 | 2–50                                                                                                                                          |
| E-mail                     | `email`                       | e-mail válido, ≤ 254, comparado em minúsculas                                                                                                 |
| Senha / Nova senha         | `password`, `newPassword`     | 8–72, ≥ 1 letra e ≥ 1 dígito → senão `WEAK_PASSWORD`                                                                                          |
| Nome ENS                   | `ensName`                     | `^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?\.eth$` → `ENS_INVALID`. Obrigatório em carteira, checkout e perfil (o frame 9:1238 do Figma marca com *) |
| Código de indicação        | `referralCode`                | Obrigatório; formato `^[A-Z0-9-]{4,20}$`; servidor aceita só códigos semeados → `REFERRAL_CODE_INVALID`                                       |
| Apelido da carteira        | `nickname` / `walletNickname` | 2–30; obrigatório também no perfil                                                                                                            |
| Endereço da carteira       | `address`                     | ethereum/polygon `^0x[a-fA-F0-9]{40}$`; solana `^[1-9A-HJ-NP-Za-km-z]{32,44}$` → `ADDRESS_INVALID`                                            |
| ENS ou carteira secundária | `secondaryEnsOrAddress`       | Opcional; ENS válido ou endereço válido para a rede                                                                                           |
| Tipo de carteira           | `walletType`                  | `metamask` / `walletconnect` / `coinbase`                                                                                                     |
| Observação do colecionador | `note`                        | Opcional, ≤ 500                                                                                                                               |
| Cupom                      | `code`                        | trim + maiúsculas, 3–20                                                                                                                       |

## 4. Endpoints

Erros 503 `SERVICE_UNAVAILABLE` e 500 `INTERNAL_ERROR` podem ocorrer em qualquer endpoint (cenários); só aparecem nas tabelas quando relevantes.

### 4.1 Sessão e conta

```ts
type RegisterRequest = { username: string; email: string; password: string }
// Campos do modal Figma 70383:239 / mobile 70399:250: Nome de usuário, E-mail, Senha, Confirmar senha.
// "Confirmar senha" é validado só no cliente (PASSWORDS_DO_NOT_MATCH). displayName inicial = username.
// "Continuar com Google/Facebook" fica desabilitado com aviso (fora do escopo, sem endpoint).
type LoginRequest = { email: string; password: string }
```

| #      | Endpoint              | Auth         | Request           | Sucesso                                             | Erros                                                        |
| ------ | --------------------- | ------------ | ----------------- | --------------------------------------------------- | ------------------------------------------------------------ |
| AUTH-1 | `POST /auth/register` | —            | `RegisterRequest` | 201 `AuthResponse` (já autenticado)                 | 400 `VALIDATION_ERROR`, 409 `EMAIL_TAKEN` / `USERNAME_TAKEN` |
| AUTH-2 | `POST /auth/login`    | —            | `LoginRequest`    | 200 `AuthResponse`                                  | 400, 401 `INVALID_CREDENTIALS`                               |
| AUTH-3 | `GET /auth/session`   | A            | —                 | 200 `AuthResponse` (mesmo token; TTL não desliza)   | 401 `UNAUTHENTICATED` / `SESSION_EXPIRED`                    |
| AUTH-4 | `POST /auth/logout`   | A (opcional) | —                 | 204; idempotente (token ausente/desconhecido → 204) | — (cliente limpa estado mesmo em falha)                      |

Expiração: TTL de sessão 60 min, não deslizante, avaliado contra `Date.now()` (controlável por
`page.clock`). Qualquer rota `A`/`G` com token expirado → 401 `SESSION_EXPIRED`. Senha armazenada no
mock como PBKDF2-SHA-256 (WebCrypto, 100 000 iterações, salt por usuário); nunca em claro.

### 4.2 Catálogo e NFTs

| #     | Endpoint                   | Auth | Request                       | Sucesso                                                                                    | Erros                                                       |
| ----- | -------------------------- | ---- | ----------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| CAT-1 | `GET /catalog/facets`      | —    | —                             | 200 `CatalogFacets`                                                                        | 503                                                         |
| CAT-2 | `GET /highlights`          | —    | —                             | 200 `Highlights`                                                                           | 503                                                         |
| CAT-3 | `GET /nfts`                | —    | `CatalogQuery` (query string) | 200 `Page<NftSummary>`                                                                     | 400 `INVALID_QUERY` (`fieldErrors` por parâmetro), 500, 503 |
| CAT-4 | `GET /nfts/:nftId`         | —    | —                             | 200 `NftDetail`                                                                            | 404 `NFT_NOT_FOUND`                                         |
| CAT-5 | `GET /nfts/:nftId/related` | —    | —                             | 200 `{ items: NftSummary[] }` (≤ 4: mesma coleção, depois mesma rede, excluindo o próprio) | 404 `NFT_NOT_FOUND`                                         |

`CatalogQuery` — os mesmos nomes são usados nos search params da rota `/` (o cliente omite valores padrão):

| Param                  | Tipo                                              | Padrão   | Regra                                                                                                            |
| ---------------------- | ------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| `q`                    | string ≤ 100                                      | —        | trim; casa `name`, `creator.name`, `collection.name`; sem diferenciar caixa/acentos                              |
| `collections`          | `CollectionSlug[]`                                | todas    | repetido ou separado por vírgula; OR dentro do filtro                                                            |
| `chains`               | `Network[]`                                       | todas    | idem                                                                                                             |
| `priceMin`, `priceMax` | `DecimalString`                                   | —        | inclusivos, sobre `price` (preço de listagem); `priceMin > priceMax` → 400                                       |
| `tab`                  | `all` / `new` / `trending`                        | `all`    | `new`: `listedAt ≥ SEED_EPOCH − 14 dias`; `trending`: `trendingScore ≥ 70` (relativo à seed, nunca `Date.now()`) |
| `sort`                 | `recent` / `price_asc` / `price_desc` / `popular` | `recent` | "Listados recentemente", "Menor preço", "Maior preço", "Mais populares"; desempate por `id`                      |
| `page`                 | inteiro ≥ 1                                       | 1        | Além de `totalPages` → 200 com `items: []` e totais reais                                                        |
| `pageSize`             | 1–48                                              | 12       | Não exposto na URL                                                                                               |

Filtros diferentes combinam com AND. NFTs esgotados permanecem listados com `status: 'sold_out'`.
No cliente, search params inválidos são saneados por Zod (`.catch(default)`), nunca geram 400.

### 4.3 Favoritos

| #     | Endpoint                      | Auth | Request | Sucesso                                         | Erros                         |
| ----- | ----------------------------- | ---- | ------- | ----------------------------------------------- | ----------------------------- |
| FAV-1 | `GET /me/favorites`           | A    | —       | 200 `Favorites`                                 | 401                           |
| FAV-2 | `PUT /me/favorites/:nftId`    | A    | —       | 200 `Favorites` (idempotente)                   | 401, 404 `NFT_NOT_FOUND`, 503 |
| FAV-3 | `DELETE /me/favorites/:nftId` | A    | —       | 200 `Favorites` (idempotente: já ausente → 200) | 401, 503                      |

### 4.4 Carrinho

```ts
type AddCartItemRequest = { nftId: string; editionId: string; quantity: number }
type UpdateCartItemRequest = { quantity: number }
type ApplyCouponRequest = { code: string }
```

| #      | Endpoint                     | Auth             | Request                 | Sucesso                                                 | Erros                                                                                                                          |
| ------ | ---------------------------- | ---------------- | ----------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| CART-1 | `GET /cart`                  | G                | —                       | 200 `Cart` (inexistente → carrinho vazio, `version: 0`) | 401                                                                                                                            |
| CART-2 | `POST /cart/items`           | G                | `AddCartItemRequest`    | 200 `Cart`                                              | 400, 401, 404 `NFT_NOT_FOUND` / `EDITION_NOT_FOUND`, 409 `OUT_OF_STOCK` / `EDITION_UNAVAILABLE` / `QUANTITY_EXCEEDS_AVAILABLE` |
| CART-3 | `PATCH /cart/items/:itemId`  | G                | `UpdateCartItemRequest` | 200 `Cart`                                              | 400, 401, 404 `CART_ITEM_NOT_FOUND`, 409 `QUANTITY_EXCEEDS_AVAILABLE` / `CART_ITEM_LOCKED`                                     |
| CART-4 | `DELETE /cart/items/:itemId` | G                | —                       | 200 `Cart` (idempotente)                                | 401, 409 `CART_ITEM_LOCKED`                                                                                                    |
| CART-5 | `PUT /cart/coupon`           | G                | `ApplyCouponRequest`    | 200 `Cart`                                              | 400 `COUPON_INVALID` / `COUPON_EXPIRED` / `COUPON_MIN_SUBTOTAL`, 401                                                           |
| CART-6 | `DELETE /cart/coupon`        | G                | —                       | 200 `Cart` (idempotente)                                | 401                                                                                                                            |
| CART-7 | `POST /cart/merge`           | A + `X-Guest-Id` | —                       | 200 `MergeResult`                                       | 401                                                                                                                            |

Regras:

- CART-2 soma à linha existente de mesmo `nftId + editionId`. Quantidade final ≤ `min(available, maxPerOrder)`, senão 409 `QUANTITY_EXCEEDS_AVAILABLE` com `details`. Carrinho com redes misturadas é permitido (bloqueio só na cotação).
- CART-3: reduções são sempre aceitas, mesmo acima do estoque; aumentos respeitam o limite. Para remover use CART-4 (`quantity` mínimo 1).
- Toda mutação incrementa `Cart.version`. Linhas com `lockedByOrderId` não podem ser alteradas nem removidas.
- CART-7: soma as linhas do visitante às do usuário, limita ao estoque e a `maxPerOrder`, reporta `adjustments`, mantém o cupom do usuário (ou adota o do visitante se o usuário não tiver), apaga o carrinho visitante. Idempotente: carrinho visitante ausente → carrinho do usuário com `adjustments: []`.

### 4.5 Cotação

```ts
type QuoteRequest = { network?: Network; wallet?: WalletSelection } // walletId da Quote = null quando oneOff
```

| #       | Endpoint       | Auth                 | Request        | Sucesso                                      | Erros                                                                                              |
| ------- | -------------- | -------------------- | -------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| QUOTE-1 | `POST /quotes` | G (`wallet` exige A) | `QuoteRequest` | 200 `Quote` (persistida no servidor por 1 h) | 400, 401 (`wallet` sem Bearer → `UNAUTHENTICATED`), 403 `WALLET_FORBIDDEN`, 404 `WALLET_NOT_FOUND` |

Cálculo (servidor é a fonte da verdade; o cliente nunca recalcula totais):

| Etapa           | Regra                                                                                                                                                                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rede efetiva    | `network` informado; senão a `network` da carteira selecionada (saved ou oneOff); senão a rede comum das linhas; se as linhas misturam redes → `network: null`, `networkFee: '0'`, issue `CHAIN_MISMATCH` `target:'cart'` (blocking)                                                            |
| Rede (linha)    | Linha com `chain ≠ network` → `CHAIN_MISMATCH` `target:'line'` (blocking)                                                                                                                                                                                                                       |
| Rede (carteira) | carteira selecionada (saved ou oneOff) com `network` ≠ rede efetiva → `CHAIN_MISMATCH` `target:'wallet'` (blocking)                                                                                                                                                                             |
| Estoque         | `available = 0` → `OUT_OF_STOCK`; `quantity > available` → `QUANTITY_EXCEEDS_AVAILABLE`; edição `unavailable` → `EDITION_UNAVAILABLE` (todas blocking)                                                                                                                                          |
| Preço           | `unitPrice ≠ priceAtAdd` → `PRICE_CHANGED` (warning)                                                                                                                                                                                                                                            |
| Subtotal        | Σ `unitPrice × quantity`                                                                                                                                                                                                                                                                        |
| Desconto        | Cupom `percent`: `floor(subtotal × pct)`; `fixed`: `min(valor, subtotal)`. Cupom expirado após aplicado → `coupon.status:'expired'`, desconto 0, issue `COUPON_EXPIRED` (warning). Abaixo do mínimo → `min_subtotal_not_met`, desconto 0, `COUPON_MIN_SUBTOTAL` (warning). Nunca vira erro HTTP |
| Taxa de rede    | Fixa por rede: ethereum `0.0042`, polygon `0.0003`, solana `0.0001`; 0 se carrinho vazio ou rede nula                                                                                                                                                                                           |
| Total           | `subtotal − discount + networkFee` (o desconto não incide sobre a taxa)                                                                                                                                                                                                                         |
| Carrinho vazio  | `EMPTY_CART` (blocking)                                                                                                                                                                                                                                                                         |
| Sem carteira    | `WALLET_REQUIRED` (`info`; impede `isPurchasable`, a página do carrinho não o exibe como erro)                                                                                                                                                                                                  |

### 4.6 Conexão de carteira (simulada)

| #    | Endpoint                                   | Auth | Request                       | Sucesso                                                                                                | Erros                                                                      |
| ---- | ------------------------------------------ | ---- | ----------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| WC-1 | `POST /wallet-connections`                 | A    | `{ wallet: WalletSelection }` | 201 `WalletConnection` (oneOff: `walletId: null`, `address` da carteira avulsa) (`status:'connected'`) | 401, 403 `WALLET_FORBIDDEN`, 404 `WALLET_NOT_FOUND`, 409 `WALLET_REJECTED` |
| WC-2 | `GET /wallet-connections/:connectionId`    | A    | —                             | 200 `WalletConnection`                                                                                 | 401, 403 `FORBIDDEN`, 404 `CONNECTION_NOT_FOUND`                           |
| WC-3 | `DELETE /wallet-connections/:connectionId` | A    | —                             | 204 (idempotente; desconexão pelo usuário, `reason:'user'`, sem evento)                                | 401                                                                        |

Desconexão pelo provedor (cenário ou controle) marca `status:'disconnected'`, incrementa `version` e emite `wallet.disconnected`.

### 4.7 Pedidos

```ts
type CreateOrderRequest = {
  quoteId: string
  wallet: WalletSelection
  connectionId: string
  network: Network
  collector: Collector
}
```

| #     | Endpoint               | Auth                  | Request                                                                   | Sucesso                                                                           | Erros                                             |
| ----- | ---------------------- | --------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------- |
| ORD-1 | `POST /orders`         | A + `Idempotency-Key` | `CreateOrderRequest`                                                      | 201 `Order` (`pending`); 200 `Order` + `Idempotent-Replayed: true` na recuperação | ver §5.2                                          |
| ORD-2 | `GET /orders/:orderId` | A                     | —                                                                         | 200 `Order` (qualquer status; `receipt` só se `confirmed`)                        | 401, 403 `ORDER_FORBIDDEN`, 404 `ORDER_NOT_FOUND` |
| ORD-3 | `GET /orders`          | A                     | `?status=pending\|confirmed\|declined&txHash=0x…&limit=1..50` (padrão 20) | 200 `{ items: Order[] }` (só do usuário, `createdAt` desc)                        | 400, 401                                          |

Ciclo de vida: criado `pending` (reserva estoque, trava as linhas do carrinho, emite `nft.updated`
por NFT afetado) → liquidação em `settleAt` (padrão `createdAt + 3000 ms`):

- `confirmed`: efetiva a venda, gera `receipt`, subtrai do carrinho **apenas** as quantidades compradas (linha zerada é removida), destrava linhas, emite `order.updated`.
- `declined`: libera a reserva (emite `nft.updated`), destrava linhas sem alterar o carrinho, emite `order.updated`.
- Estados terminais nunca mudam. A liquidação é persistida (`settleAt`): se a página recarregar, o mock liquida no boot ou na próxima leitura e emite o evento quando houver socket conectado.
- O recibo é o snapshot do pedido; mudanças posteriores no catálogo não o alteram.

### 4.8 Perfil

```ts
type UpdateProfileRequest = Partial<{
  displayName: string
  username: string
  email: string
  ensName: string
  walletNickname: string
}>
type ChangePasswordRequest = { currentPassword: string; newPassword: string }
```

| #     | Endpoint                    | Auth | Request                                       | Sucesso                                                   | Erros                                                                                                                                                |
| ----- | --------------------------- | ---- | --------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| PRF-1 | `GET /me/profile`           | A    | —                                             | 200 `Profile`                                             | 401                                                                                                                                                  |
| PRF-2 | `PATCH /me/profile`         | A    | `UpdateProfileRequest` (≥ 1 campo)            | 200 `Profile`                                             | 400 `VALIDATION_ERROR`, 401, 409 `EMAIL_TAKEN` / `USERNAME_TAKEN` (+ `fieldErrors`)                                                                  |
| PRF-3 | `PUT /me/profile/avatar`    | A    | multipart, campo `file`: png/jpeg/webp ≤ 2 MB | 200 `Profile`                                             | 400 `AVATAR_TYPE` / `AVATAR_TOO_LARGE`, 401                                                                                                          |
| PRF-4 | `DELETE /me/profile/avatar` | A    | —                                             | 200 `Profile` (`avatarUrl: null`; idempotente)            | 401                                                                                                                                                  |
| PRF-5 | `POST /me/password`         | A    | `ChangePasswordRequest`                       | 204 (revoga as outras sessões do usuário, mantém a atual) | 400 com `fieldErrors.currentPassword` `INVALID_CURRENT_PASSWORD` (**não é 401**), `fieldErrors.newPassword` `WEAK_PASSWORD` / `SAME_AS_CURRENT`, 401 |

O mock reduz o avatar para 256×256 WebP e guarda como data URL (cabe no `localStorage`). A confirmação de senha é validada só no cliente.

### 4.9 Carteiras

```ts
type CreateWalletRequest =
  | ({ role: 'primary' | 'secondary'; sameAsPrimary?: false } & WalletFields)
  | { role: 'secondary'; sameAsPrimary: true }
type UpdateWalletRequest =
  | Partial<WalletFields> // ≥ 1 campo; sem sameAsPrimary
  | ({ sameAsPrimary: false } & WalletFields) // desfaz o espelhamento: todos os campos obrigatórios
  | { sameAsPrimary: true } // espelha a principal; sem outros campos
// role é imutável: enviar `role` → 400
```

| #     | Endpoint                      | Auth | Request               | Sucesso          | Erros                                                                                                                                                               |
| ----- | ----------------------------- | ---- | --------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WAL-1 | `GET /me/wallets`             | A    | —                     | 200 `WalletList` | 401                                                                                                                                                                 |
| WAL-2 | `POST /me/wallets`            | A    | `CreateWalletRequest` | 201 `WalletList` | 400 (`ADDRESS_INVALID`, `ENS_INVALID`, `REFERRAL_CODE_INVALID`, `REQUIRED`…), 401, 409 `WALLET_ROLE_TAKEN` / `WALLET_ADDRESS_DUPLICATE` / `PRIMARY_WALLET_REQUIRED` |
| WAL-3 | `PATCH /me/wallets/:walletId` | A    | `UpdateWalletRequest` | 200 `WalletList` | 400, 401, 403 `WALLET_FORBIDDEN`, 404 `WALLET_NOT_FOUND`, 409 `WALLET_ADDRESS_DUPLICATE`                                                                            |

Exatamente um slot principal e um secundário. `sameAsPrimary: true` na secundária
("Igual à carteira principal") espelha os campos da principal na leitura e não é selecionável
separadamente no checkout. Trocar `sameAsPrimary` para `false` exige enviar todos os `WalletFields` (`{ sameAsPrimary: false }` sozinho ou com campos parciais é 400); `{ sameAsPrimary: true }` não admite outros campos.
`secondaryEnsOrAddress` é opcional (§3): pode ser omitido ou `null`; o formulário do cliente converte `""` em `null` antes de enviar (uma string vazia enviada falha como `ADDRESS_INVALID`).
**Validação de endereço no PATCH:** o schema só valida o endereço contra a rede quando `network` e `address` vêm juntos no corpo. Um `PATCH` com `address` (ou `secondaryEnsOrAddress`) sem `network` é validado **pelo servidor contra a `network` armazenada** da carteira (o mock deve fazê-lo), com `ADDRESS_INVALID` em caso de falha.
**Checkout:** com carteira cadastrada, os campos vêm dela e ficam travados (`kind:'saved'`); sem carteira cadastrada, ou com "Usar outra carteira?" marcado, os campos ficam editáveis e o pedido usa `kind:'oneOff'` (validação igual a WAL-2, sem salvar). A mesma `WalletSelection` vai para QUOTE-1, WC-1 e ORD-1; a cotação e o pedido verificam a regra de rede (`CHAIN_MISMATCH`) com a `network` da carteira avulsa.
Exclusão de carteira e troca de papéis estão fora do escopo do desafio (consulta, cadastro e atualização).

## 5. Idempotência de pedidos

### 5.1 Ciclo de vida da chave (cliente)

| Regra            | Detalhe                                                                                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escopo           | **Uma chave por (userId, quoteId) por tentativa de revisão.** Gerada (`crypto.randomUUID()`) quando a revisão é aberta para uma cotação.                                                                       |
| Registro         | `sessionStorage['kurio:checkout:<userId>'].attempt = { quoteId, quoteHash, idempotencyKey, bodyHash, state: 'review' \| 'submitted' \| 'resolved', orderId \| null }`                                          |
| Nova chave       | Somente quando `quoteId` muda **e** `state = 'review'` (re-cotação, `QUOTE_STALE`, `QUOTE_EXPIRED`, `IDEMPOTENCY_KEY_REUSED`).                                                                                 |
| Trava            | Ao enviar, `state = 'submitted'`: a chave e o corpo ficam congelados até obter um `Order` ou um 4xx definitivo. Eventos `nft.updated` (inclusive os da própria reserva) **não** geram nova chave nesse estado. |
| Reenvio          | Timeout, erro de rede, 503, `WALLET_DISCONNECTED` (após reconectar) e retorno pós-login reutilizam a mesma chave e o mesmo corpo canônico.                                                                     |
| Refresh          | `state = 'submitted'` sem `orderId` → reenvio automático com a mesma chave (replay ou criação, conforme o servidor); com `orderId` → `GET /orders/:id`.                                                        |
| Troca de usuário | Registro de outro `userId` é descartado.                                                                                                                                                                       |

### 5.2 Ordem de verificação no servidor (`POST /orders`)

A latência simulada é aplicada **antes** da verificação 1; as verificações 3–12 rodam de forma síncrona (atômica), então duas requisições concorrentes com a mesma chave resultam em uma criação e um replay.

| #   | Verificação                                                                                                                                                   | Resultado em falha                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1   | Sessão                                                                                                                                                        | 401 `UNAUTHENTICATED` / `SESSION_EXPIRED` (nenhum pedido criado)                  |
| 2   | Cabeçalho `Idempotency-Key` presente e uuid                                                                                                                   | 400 `IDEMPOTENCY_KEY_MISSING` / `IDEMPOTENCY_KEY_INVALID`                         |
| 3   | Busca `(userId, key)`: hash igual → **200** com o estado atual do pedido + `Idempotent-Replayed: true`, mesmo que preços tenham mudado; hash diferente → erro | 409 `IDEMPOTENCY_KEY_REUSED`                                                      |
| 4   | Schema do corpo e regras de campo (incl. `collector.referralCode` semeado)                                                                                    | 400 `VALIDATION_ERROR`                                                            |
| 5   | Carteira existe e pertence ao usuário                                                                                                                         | 404 `WALLET_NOT_FOUND` / 403 `WALLET_FORBIDDEN`                                   |
| 6   | Cotação existe, pertence ao usuário, `walletKey`/`network` coincidem                                                                                          | 404 `QUOTE_NOT_FOUND` / 403 `QUOTE_FORBIDDEN` / 400 `QUOTE_PARAMS_MISMATCH`       |
| 7   | Conexão existe, é da carteira e está `connected`                                                                                                              | 404 `CONNECTION_NOT_FOUND` / 409 `WALLET_DISCONNECTED`                            |
| 8   | `now < quote.expiresAt`                                                                                                                                       | 409 `QUOTE_EXPIRED`                                                               |
| 9   | Rede: `network = wallet.network` e toda linha com `chain = network`                                                                                           | 409 `CHAIN_MISMATCH`                                                              |
| 10  | Recalcula a cotação; `hash` diferente (preço, estoque, cupom, taxa, `cartVersion`)                                                                            | 409 `QUOTE_STALE` com `details.quote` (nova cotação, novo id) e `details.changes` |
| 11  | Cotação recalculada sem issue `blocking`                                                                                                                      | 409 `QUOTE_NOT_PURCHASABLE` (`OUT_OF_STOCK` etc. em `details.issues`)             |
| 12  | Cria: reserva estoque, trava linhas, grava `(userId, key) → { bodyHash, orderId }` (TTL 24 h), emite `nft.updated`, agenda liquidação                         | 201 `Order`                                                                       |

Erros não são gravados contra a chave. Chaves são isoladas por usuário.

### 5.3 Hashes canônicos

| Hash         | Conteúdo (JSON com chaves ordenadas, SHA-256 hex)                                                                                                                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bodyHash`   | `{ quoteId, wallet (saved → walletId; oneOff → campos normalizados), network, collector }` com strings trimadas, `email` em minúsculas, `note` vazia omitida. **`connectionId` fica fora** para que reconectar e reenviar recupere o mesmo pedido. |
| `quote.hash` | `{ cartVersion, network, walletKey, lines: [{ itemId, editionId, quantity, unitPrice, purchasable }], couponCode, couponStatus, subtotal, discount, networkFee, total }` (sem `nftVersion`: uma mudança em outra edição não invalida a cotação).   |

## 6. Eventos Socket.IO

Conexão: `io(VITE_SOCKET_URL ?? location.origin, { path: '/socket.io', transports: ['websocket'], auth: { token } })`.
Token válido → o socket entra em `user:<userId>`; ausente, inválido ou expirado → conecta como
visitante (só o público). Nome do evento no Socket.IO = `type`; argumento único = envelope.

```ts
type EventEnvelope<T extends string, K extends string, P> = {
  eventId: string // uuid v4; um reenvio duplicado mantém o MESMO eventId
  type: T
  resource: { kind: K; id: string }
  version: number // version do recurso APÓS a mudança (mesmo contador do REST)
  occurredAt: string
  userId: string | null // null = público; senão, dono do recurso
  payload: P
}

type NftUpdatedEvent = EventEnvelope<
  'nft.updated',
  'nft',
  {
    price: DecimalString
    status: NftStatus
    totalAvailable: number
    editions: {
      id: string
      price: DecimalString | null
      available: number
      status: EditionStatus
      unavailableReason: 'NOT_OFFERED' | 'PAUSED' | null
    }[]
    changed: ('price' | 'availability')[]
    reason: 'price_changed' | 'availability_changed' | 'reserved' | 'released' | 'sold'
  }
> // snapshot completo dos campos mutáveis: aplicar = substituir

type OrderUpdatedEvent = EventEnvelope<
  'order.updated',
  'order',
  {
    status: OrderStatus
    updatedAt: string
    declineReason: DeclineReason | null
    receipt: Receipt | null
  }
>

type WalletDisconnectedEvent = EventEnvelope<
  'wallet.disconnected',
  'wallet-connection',
  {
    walletId: string | null
    walletKey: string
    network: Network
    reason: 'provider' | 'timeout'
    disconnectedAt: string
  }
>
```

| Evento                | Sala / visibilidade                     | `userId` | Emitido quando                                                                                            |
| --------------------- | --------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------- |
| `nft.updated`         | Todos os sockets (inclusive visitantes) | `null`   | Qualquer mudança de preço/estoque/status de edição: controle do mock, cenários, reserva, venda, liberação |
| `order.updated`       | `user:<userId>`                         | dono     | `pending → confirmed` ou `pending → declined` (uma vez; terminais)                                        |
| `wallet.disconnected` | `user:<userId>`                         | dono     | Queda simulada da conexão                                                                                 |

Nota: `reason: 'sold'` existe no enum mas nunca é produzido pelo mock: a reserva já tira o estoque e a confirmação do pedido emite só `order.updated`; o cliente deve tolerá-lo.

Regras de aceitação no cliente (ordem): 1) validação Zod (inválido → descarta); 2) `eventId` já
visto (LRU de 500) → descarta; 3) evento privado com `userId ≠` usuário atual, ou vindo de um socket
de sessão anterior → descarta; 4) `version ≤ max(versão no cache, última versão vista)` → descarta
(antigo); 5) aplica patch; efeitos (toast, anúncio, navegação) no máximo uma vez por
`(resource, version)` e uma vez por pedido terminal. Eventos emitidos enquanto o cliente está
desconectado são perdidos (sem buffer); a reconexão reconcilia via REST.

## 7. Controle do mock e cenários

Disponível somente com `VITE_ENABLE_MOCKS=true` (dev, demo e testes). Também exposto como
`window.__mock` (mesmas operações) e no painel de cenários. Toda operação muta o **servidor mock**
(DB + emissão de eventos), nunca a UI.

| #       | Endpoint                                         | Request                                                 | Efeito                                                                                                                                                                            |
| ------- | ------------------------------------------------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MOCK-1  | `POST /__mock/reset`                             | `{ scenarios?: ScenarioId[] }`                          | Restaura a seed byte a byte, limpa sessões, chaves de idempotência, cotações e conexões; rearma cenários one-shot; 204                                                            |
| MOCK-2  | `GET /__mock/state`                              | —                                                       | 200 `{ scenarios, seedVersion, now, available }` (`available`: todos os `ScenarioId`, para o painel de dev)                                                                       |
| MOCK-3  | `PUT /__mock/scenarios`                          | `{ scenarios: ScenarioId[] }`                           | Ativa cenários (rearmando os one-shot); 204                                                                                                                                       |
| MOCK-4  | `PATCH /__mock/nfts/:nftId`                      | `{ editions: { id; price?; available?; status? }[] }`   | Muta o NFT, incrementa `version`, emite `nft.updated`; 200 `NftDetail`                                                                                                            |
| MOCK-5  | `POST /__mock/orders/:orderId/settle`            | `{ status: 'confirmed' \| 'declined'; declineReason? }` | Liquida pedido pendente agora; 200 `Order` (terminal → 409 `ORDER_NOT_PENDING`)                                                                                                   |
| MOCK-6  | `POST /__mock/wallet-connections/:id/disconnect` | —                                                       | Derruba a conexão, emite `wallet.disconnected`; 204                                                                                                                               |
| MOCK-7  | `POST /__mock/socket/duplicate-last`             | `{ type?: string }`                                     | Reemite o último envelope (mesmo `eventId`); 204                                                                                                                                  |
| MOCK-8  | `POST /__mock/socket/stale`                      | `{ nftId }`                                             | Emite `nft.updated` com `version − 1` e snapshot anterior (novo `eventId`); 204 (404 se o NFT não existe; 400 se ainda está na `version` 1: na seed intacta faça um MOCK-4 antes) |
| MOCK-9  | `POST /__mock/socket/disconnect`                 | `{ blockReconnectMs?: number }`                         | Servidor fecha os sockets; recusa reconexão pelo período; 204                                                                                                                     |
| MOCK-10 | `POST /__mock/sessions/expire`                   | `{ userId?: string }`                                   | Expira sessões (todas ou de um usuário); 204                                                                                                                                      |

Seleção: `?scenario=a,b` na carga da página (lido no boot do mock, persistido em
`localStorage['kurio-mock:scenarios']`; os search params das rotas descartam a chave), painel de
dev ou MOCK-3. Cenários compõem; em conflito de latência vale o último. One-shot = dispara uma vez
por ativação.

| ScenarioId                   | O que faz                                                                                                                                       | Fluxo coberto                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `default`                    | REST com latência fixa de 200 ms; pedidos confirmam 3000 ms após a criação; socket estável                                                      | Fluxo feliz (busca, compra completa), formulários e teclado; comparação visual; Lighthouse |
| `catalog-empty`              | `GET /nfts` vazio e `GET /highlights` → `{ featured: null, items: [] }` (facets mantêm contagens globais)                                       | Catálogo vazio e estados de carregamento                                                   |
| `slow`                       | +2500 ms em todos os GET e em `POST /quotes`                                                                                                    | Skeletons durante carregamento lento                                                       |
| `latency-variable`           | Latência pseudoaleatória 100–1500 ms (PRNG seed 42; sequência reinicia no reset)                                                                | Busca e paginação                                                                          |
| `out-of-order`               | `GET /nfts`: requisições ímpares 1500 ms, pares 150 ms (por ordem de chegada)                                                                   | Busca e paginação                                                                          |
| `offline`                    | Todo REST (exceto `/__mock`) → erro de rede; socket derrubado e reconexão recusada enquanto ativo                                               | Falha e nova tentativa                                                                     |
| `timeout`                    | `GET /nfts` e `GET /nfts/:id` respondem após 15 000 ms (> timeout de 10 000 ms)                                                                 | Falha e nova tentativa                                                                     |
| `http-500`                   | `GET /nfts` → 500 `INTERNAL_ERROR`                                                                                                              | Falha e nova tentativa                                                                     |
| `http-503`                   | `GET /nfts` e `GET /nfts/:id` → 503, `retryAfterMs: 1000`                                                                                       | Falha e nova tentativa                                                                     |
| `flaky-then-ok`              | 3 primeiras `GET /nfts` após ativação → 503; depois sucesso (supera os 2 retries automáticos, exigindo "Tentar novamente")                      | Falha e nova tentativa                                                                     |
| `session-expired`            | Ao ativar, expira todas as sessões; próxima chamada autenticada → 401 `SESSION_EXPIRED`                                                         | Expiração de sessão                                                                        |
| `session-expire-on-checkout` | One-shot: 1ª `POST /orders` autenticada expira a sessão e responde 401 (verificação 1, nada criado)                                             | Expiração de sessão; recuperação do mesmo pedido                                           |
| `form-server-validation`     | `PATCH /me/profile`, `POST`/`PATCH /me/wallets`, `POST /me/password` → 400 com `fieldErrors` determinísticos mesmo com entrada válida           | Erros de validação do servidor em perfil e carteiras                                       |
| `favorite-fail`              | `PUT`/`DELETE /me/favorites/*` → 503, `retryAfterMs: 1000`                                                                                      | Favoritos: falha de mutation e recuperação                                                 |
| `price-changed`              | One-shot: na 1ª `POST /orders`, preço da edição da 1ª linha +10% (4 casas), emite `nft.updated`, responde 409 `QUOTE_STALE`                     | Mudança de preço durante o checkout                                                        |
| `edition-sold-out`           | One-shot: na 1ª `POST /orders`, `available = 0` na edição da 1ª linha, emite `nft.updated`, 409 `QUOTE_STALE` (nova cotação com `OUT_OF_STOCK`) | Mudança de disponibilidade durante o checkout                                              |
| `timeout-after-create`       | 1ª requisição por chave cria o pedido e responde após 15 000 ms; replays respondem em 200 ms                                                    | Timeout com recuperação do mesmo pedido                                                    |
| `payment-declined`           | Pedidos novos recusam (`insufficient_funds`) 3000 ms após a criação                                                                             | Falha de pagamento                                                                         |
| `payment-pending-long`       | Pedidos novos ficam `pending` até MOCK-5                                                                                                        | Retomada de pedido pendente                                                                |
| `wallet-rejected`            | `POST /wallet-connections` → 409 `WALLET_REJECTED`                                                                                              | Variação do checkout (carteira recusada)                                                   |
| `wallet-disconnect`          | Conexões caem 2000 ms após criadas (emite `wallet.disconnected`); `POST /orders` → 409 `WALLET_DISCONNECTED`                                    | Variação do checkout (carteira desconectada)                                               |

Notas de MOCK-4: `status` é aplicado edição a edição. `sold_out` zera `available`; `unavailable` pausa a edição (`PAUSED`, preço `null`); `available` só limpa o motivo e exige que a edição tenha preço (senão 400 `VALIDATION_ERROR`). `available` **não** é alterado por `status: 'available'`: com `available: 0` a edição continua lida como `sold_out`, porque o status é derivado do estoque. Envie `available` junto para repor estoque.

Notas de MOCK-7/8/9 e de sessão: MOCK-7 sem envelope anterior (ou sem nenhum do `type` pedido) → 404 `NOT_FOUND`; reemite para a mesma audiência (um envelope privado duplicado nunca chega a outro usuário). MOCK-8 usa o snapshot anterior registrado pela última mudança do NFT (depois de um reset/recarregamento, o snapshot atual com `version − 1`); NFT inexistente → 404 `NFT_NOT_FOUND`; NFT ainda na `version` 1 (não existe versão anterior) → 400 `VALIDATION_ERROR` em `nftId`. MOCK-9 usa `blockReconnectMs` padrão 0 e uma chamada posterior sobrescreve o bloqueio anterior (`0` o levanta); `window.__mock.disconnectSockets({ blockReconnectMs })`. MOCK-1 fecha os sockets, limpa o buffer e o bloqueio; o cenário `offline` (ao ativar) fecha os sockets e recusa novas conexões enquanto durar. Sessão expirada (MOCK-10, `session-expired`, TTL): o socket continua conectado, mas passa a receber só eventos públicos (a sessão é reavaliada a cada entrega). Só `window.__mock.emitEvent(envelope)` não tem endpoint HTTP (`window.__mock.staleNft(nftId)` e `duplicateLast(type?)` espelham MOCK-8/7): entrega um envelope válido (Zod) à audiência do seu `userId`.

Fluxos naturais, sem cenário: conflito de cadastro (e-mail de A ou B); NFT inexistente
(`nft_999`); cupom inválido/expirado (`NAOEXISTE`, `EXPIRED20`); acesso não autorizado
(B abre pedido de A → 403); duplicata/antigo/desconexão via MOCK-7/8/9;
mudança de preço com carrinho aberto via MOCK-4.

## 8. Fixtures semeadas (resumo)

`SEED_EPOCH = 2026-06-01T12:00:00.000Z`. Seed determinística (PRNG seed 42), persistida em
`localStorage['kurio-mock:db:v1']`. Imagens locais em `public/images/nfts/`.

| Item                 | Valor                                                                                                                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFTs                 | 64 (`nft_001`..`nft_064`), 9 coleções, 3 redes, preços de listagem 0.02–12.30 ETH com ≤ 4 casas decimais, 4 edições cada (algumas `unavailable`), ABERTA com supply 1000                                                                              |
| Usuário A            | `usr_a` · Ana Ribeiro · `@anaribeiro` · `ana@kurio.test` · senha `Ana@Kurio2026` · principal ethereum (MetaMask) + secundária polygon (WalletConnect) · favoritos `nft_001`, `nft_003`, `nft_010` · 1 pedido confirmado `ord_a_0001` · carrinho vazio |
| Usuário B            | `usr_b` · Beatriz Lima · `@beatrizlima` · `beatriz@kurio.test` · senha `Bia@Kurio2026` · só principal solana (Coinbase Wallet) · favorito `nft_004` · carrinho com `nft_006-1of10` × 1                                                                |
| Cupons               | `KURIO10` 10%, sem mínimo, válido até 2099 · `MINT15` 15%, subtotal mínimo 1.0 ETH · `EXPIRED20` expirado em 2025-01-01 · inválido de exemplo: `NAOEXISTE`                                                                                            |
| Códigos de indicação | `KURIO-2026`, `GREENMINT`, `AMIGO-MINT`                                                                                                                                                                                                               |
| Taxas de rede        | ethereum 0.0042 · polygon 0.0003 · solana 0.0001                                                                                                                                                                                                      |

NFTs de referência para os testes (propriedades garantidas pela seed):

| id        | Rede     | Propriedade                                                                                |
| --------- | -------- | ------------------------------------------------------------------------------------------ |
| `nft_001` | ethereum | `Highlights.featured`; 4 edições disponíveis (1/1 4.20, 1/10 1.25, 1/50 0.45, ABERTA 0.08) |
| `nft_002` | ethereum | 1/1 `sold_out`; demais disponíveis (edição indisponível)                                   |
| `nft_003` | polygon  | Disponível; junto com `nft_001` gera `CHAIN_MISMATCH`                                      |
| `nft_004` | solana   | Disponível                                                                                 |
| `nft_005` | ethereum | Todas as edições esgotadas → `status: 'sold_out'`                                          |
| `nft_006` | ethereum | 1/10 com `available: 2` (limite de quantidade)                                             |
| `nft_007` | ethereum | 1/50 a 0.1 e ABERTA a 0.2 (precisão: 0.1 + 0.2 = 0.3 exato)                                |
| `nft_008` | polygon  | 1/1 `unavailable` (`NOT_OFFERED`)                                                          |
| `nft_999` | —        | Não existe → 404                                                                           |
