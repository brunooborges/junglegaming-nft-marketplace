# Arquitetura — Kurio NFT Marketplace

Contratos detalhados: [`docs/contracts.md`](docs/contracts.md). Plano: [`docs/PLAN.md`](docs/PLAN.md).
Decisões de produto: [`docs/progress/decisions.md`](docs/progress/decisions.md).

## 1. Visão geral

SPA React servida estaticamente (Vercel). Toda a "API" (REST + Socket.IO) é simulada na camada de
rede por MSW, ativada por `VITE_ENABLE_MOCKS` e presente no build de demonstração. A UI não contém
dados fictícios nem caminhos alternativos de negócio: ela fala HTTP/WebSocket como falaria com um
backend real.

```
UI (routes + features) ──► TanStack Query ──► api fns ──► Axios ──► [rede]
        ▲                        ▲                                      │
        │                        │ patch/invalidate               MSW (http) ── mock DB (localStorage)
        │                  realtime reducer ◄── socket.io-client ◄─ MSW (ws + socket.io-binding) ┘
```

## 2. Stack e motivos

| Responsabilidade | Escolha                                                                                        | Por quê                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Build            | Vite + React 19 + TS `strict`                                                                  | Recomendado para Vercel; dev loop rápido                   |
| Pacotes          | pnpm (versão fixada em `packageManager`, lockfile versionado)                                  | Checkout limpo reprodutível                                |
| Rotas            | TanStack Router (file-based, search params validados com Zod)                                  | URL é o estado do catálogo; guards via `beforeLoad`        |
| Estado remoto    | TanStack Query v5 + fábrica de query keys                                                      | Cache, dedupe, cancelamento, otimismo                      |
| HTTP             | Axios (instância única, interceptors)                                                          | Exigido; normaliza erros em `ApiError`                     |
| Contratos        | Zod em `src/contracts/` (cliente e mocks)                                                      | Um contrato, dois consumidores; tipos inferidos            |
| Tempo real       | `socket.io-client` (`transports: ['websocket']`)                                               | Exigido; ver §13                                           |
| Mocks            | MSW v2 (`http`, `ws`) + `@mswjs/socket.io-binding`                                             | Mocks na camada de rede, reaproveitados em dev/demo/testes |
| UI               | Tailwind v4 + shadcn/ui retematizado com tokens do Figma                                       | Exigido; tokens em `@theme`                                |
| Testes           | Playwright (desktop 1440, tablet 768, mobile 390) + Vitest (unidades) + `@axe-core/playwright` | §9 do brief                                                |
| Auditoria        | `@lhci/cli`, `lighthouserc.cjs` versionado                                                     | §10 do brief                                               |

## 3. Rotas

| Rota                                   | Tela                                                                  | Acesso                         |
| -------------------------------------- | --------------------------------------------------------------------- | ------------------------------ |
| `/`                                    | Início (destaques + catálogo; search params = `CatalogQuery`)         | Público                        |
| `/nft/$nftId`                          | Detalhe                                                               | Público                        |
| `/cart`                                | Carrinho                                                              | Público (visitante ou usuário) |
| `/checkout`                            | Pagamento                                                             | Autenticado                    |
| `/orders/$orderId`                     | Status / recibo (recibo só se `confirmed`)                            | Autenticado (dono)             |
| `/login`, `/register`                  | Diálogo sobre o marketplace (desktop) / página (mobile); `?redirect=` | Só visitante                   |
| `/account/profile`, `/account/wallets` | Conta                                                                 | Autenticado                    |
| `/explorer/tx/$hash`                   | Explorer simulado (O2), declara ser simulação                         | Público                        |
| `*`                                    | 404                                                                   | —                              |

`redirect` aceita apenas caminhos internos (começa com `/`, não com `//` nem `/\`, sem esquema, sem caracteres de controle, até 2048 caracteres) que casem com uma rota conhecida (`KNOWN_ROUTE_PATTERNS` em `src/lib/paths.ts`, conferida contra a árvore de rotas por `src/app/known-routes.test.ts`); `/login` e `/register` são recusados (laço); caso contrário vira `/`. `sanitizeRedirect` está em `src/lib/redirect.ts`.

- `/login` e `/register` são filhas do layout sem caminho `_auth` (`routes/_auth.tsx`): o diálogo (a partir de 768 px) ou a página (abaixo) vive no layout, então Entrar ↔ Criar conta troca só o conteúdo e o foco continua no diálogo. `validateSearch` (`redirect`, `reason=expired`) e o guard `requireGuest` ficam no layout.
- Fechar o diálogo (X, Esc, overlay) vai para o `redirect` se ele for público; um `redirect` privado levaria de volta ao guard, que reabriria o diálogo, então o destino é `/` (`closeTarget`).
- `/checkout` (Passo 12) é privada (`requireAuth`): formulário do coletor, carteira, cotação do servidor e pedido idempotente (§10). `/orders/$orderId` (Passo 13) mostra o status ou o recibo (só `confirmed`, só do dono). Não existe a rota `/explorer/tx/$hash` (O2): o hash da transação é texto no recibo.
- Abaixo de 768 px, login e cadastro são páginas cheias sem cabeçalho, rodapé nem tab bar (Figma); o wordmark leva ao início.

## 4. Estrutura de pastas e regras de import

```
src/
  main.tsx                 # await enableMocks() (se VITE_ENABLE_MOCKS) → render
  app/                     # providers, router, ErrorBoundary, Toaster/live region
  routes/                  # file routes finas: validateSearch, beforeLoad, loader → componentes de features
  features/
    catalog/  nft/  favorites/  cart/  checkout/  orders/  auth/  profile/  wallets/
      api.ts               # funções Axios tipadas (parse Zod)
      queries.ts           # queryOptions + hooks de mutation
      components/          # UI da feature
      index.ts             # API pública da feature
  contracts/               # schemas Zod + tipos inferidos (common, auth, catalog [NFT + catálogo], favorites, cart, quote, order, profile, wallet, events, errors; index re-exporta tudo)
  lib/
    http/                  # client.ts (instância Axios + request/requestNoContent), api-error.ts, interceptors.ts, session-events.ts
    env.ts  money.ts  query-keys.ts  catalog-query.ts  query-client.ts  ids.ts  storage.ts  redirect.ts  hash.ts
  realtime/                # socket.ts (fábrica), SocketProvider.tsx, event-reducer.ts, dedupe.ts, reconcile.ts
  components/
    ui/                    # shadcn retematizado
    layout/                # header, footer, tab bar mobile, account sidebar
    feedback/              # skeletons, empty/error states, LiveRegion
  hooks/  styles/
  mocks/                   # ÚNICO lugar com dados fictícios
    browser.ts  clock.ts
    db/  seed/  handlers/  scenarios/  socket/  control/
e2e/                       # Playwright: fixtures/, specs/, visual/ (testDir do playwright.config.ts)
```

| Camada               | Pode importar                                                                          | Não pode importar                    |
| -------------------- | -------------------------------------------------------------------------------------- | ------------------------------------ |
| `routes/`            | `features/*/index`, `components`, `lib`                                                | `mocks`                              |
| `features/x`         | `contracts`, `lib`, `realtime`, `components`, `hooks`, `features/y/index` (sem ciclos) | internals de outra feature, `mocks`  |
| `realtime/`          | `contracts`, `lib`                                                                     | `features`, `mocks`                  |
| `lib/`, `contracts/` | `lib`, `contracts` (contracts só depende de `zod`)                                     | React, `features`, `mocks`           |
| `mocks/`             | `contracts`, `lib` (money, hash)                                                       | `features`, `components`, `realtime` |
| `main.tsx`           | `mocks/browser` via `import()` dinâmico atrás de `VITE_ENABLE_MOCKS`                   | —                                    |

Imposto por ESLint (`eslint.boundaries.js`, importado por `eslint.config.js`): um bloco `no-restricted-imports` + `no-restricted-syntax` por pasta, valendo para o alias (`@/x`) **e** para caminhos relativos (`../x`). Além da tabela:

- `mocks`, estático ou por `import()` dinâmico, só em `src/main.tsx`; nenhuma outra pasta de código de aplicação (`routes`, `app`, `hooks`, `features`, `realtime`, `components`, `lib`, `contracts`, arquivos soltos de `src/`) o importa.
- `lib/`: também não importa `components`, `realtime`, `routes`, `app` nem `react`/`react-dom`, e não carrega `features` nem por `import()`.
- `realtime/`: não importa `features`, `components` nem `mocks`. `components/`: não importa `features` nem `mocks`.
- `features/`, `routes/`, `app/` e `hooks/`: outra feature só pelo `index` (`@/features/x`, nunca `@/features/x/api` nem `../../x/api`); dentro de `features/x/…`, um import relativo que sobe até `features/` é proibido (use o alias).
- `contracts/`: só `zod` e arquivos irmãos (`./x`); testes de `contracts/` também podem usar `vitest`.
- `mocks/`: não importa `features`, `components` nem `realtime` (nem por `import()`).

**Isentos:** `src/main.tsx` (único arquivo que carrega `@/mocks/enable`, por `import()` atrás do literal `import.meta.env.VITE_ENABLE_MOCKS === 'true'`) e `src/test/**` (helpers de teste). Arquivos `*.test.ts(x)` dentro das pastas seguem as regras da pasta, com uma exceção explícita (Passo 7): testes de integração de `features/`, `routes/`, `app/` e `realtime/` podem importar `@/mocks/test/**` (kit do MSW em Node) e `@/mocks/seed/constants` (fixtures públicas, folha sem dependências, a mesma que o e2e usa), só pelo alias; qualquer outro caminho de `mocks` segue proibido (regex em `eslint.boundaries.js`; um `group` com `!` não serve porque a pasta-pai `@/mocks` já está excluída).

## 5. Fluxo de dados

1. Rota valida search params (Zod, `.catch` para saneamento) e chama `queryClient.ensureQueryData` no `loader` quando útil.
2. Componentes usam `useQuery(featureQueryOptions(...))` / `useMutation`.
3. `api.ts` chama Axios com `signal` do Query; o interceptor adiciona `Authorization`, `X-Guest-Id`, `X-Request-Id`.
4. Resposta 2xx → `request(schema, config)` (`src/lib/http/client.ts`) faz `schema.safeParse` → tipo inferido. Falha de schema → `ApiError{kind:'schema', code:'SCHEMA_MISMATCH'}` (`details.issues` com caminho/código). Respostas 204 usam `requestNoContent`.
5. Erros → `ApiError { kind: 'http' | 'network' | 'timeout' | 'aborted' | 'schema' | 'unknown', status?, code, message, fieldErrors?, details?, retryAfterMs?, requestId? }`. `network` = sem resposta do servidor (`ERR_NETWORK`, `ECONN*`, DNS); `unknown` = erro de programação ou de configuração (URL inválida, exceção do adaptador; código `UNKNOWN_ERROR`) e nunca é repetido. Corpo de erro fora do contrato (proxy, HTML) vira `INTERNAL_ERROR` / `SERVICE_UNAVAILABLE` / `NOT_FOUND` / `FORBIDDEN` conforme o status, ou `UNKNOWN_ERROR` nos demais; um corpo com a forma do contrato mas com `code` desconhecido também vira `UNKNOWN_ERROR`, mantendo a `message` do servidor. `retryAfterMs` vem do corpo ou do cabeçalho `Retry-After`. `details` tipado por código: `parseErrorDetails(code, details)` (`src/contracts/error-details.ts`).
6. Interceptor de resposta: `SESSION_EXPIRED`, ou `UNAUTHENTICATED` em requisição que levava token, dispara `sessionExpired` (por código, nunca só pelo status: `INVALID_CREDENTIALS` e `INVALID_CURRENT_PASSWORD` não disparam). O evento carrega `token` (o Bearer que a requisição levou, ou `null`): o módulo de sessão ignora o evento se esse token não é mais o da sessão atual (401 atrasado). `Authorization` e `X-Guest-Id` só são enviados a URLs da API (relativas, ou de mesma origem que o `baseURL`), nunca a terceiros.
7. UI renderiza estados: skeleton (primeira carga), dados, vazio, erro com "Tentar novamente", indicador de atualização em segundo plano (`isFetching && !isPending`).

## 6. Mapa de query keys

`U` = userId, `G` = guestId, `owner` = `['user', U]` ou `['guest', G]`. Todo dado privado fica sob `['user', U]`.

| Fábrica                      | Key                                                       | Endpoint                          |
| ---------------------------- | --------------------------------------------------------- | --------------------------------- |
| `qk.session()`               | `['session']`                                             | AUTH-3                            |
| `qk.catalog.facets()`        | `['catalog','facets']`                                    | CAT-1                             |
| `qk.catalog.highlights()`    | `['catalog','highlights']`                                | CAT-2                             |
| `qk.catalog.list(p)`         | `['catalog','list', NormalizedCatalogQuery]`              | CAT-3                             |
| `qk.nft.detail(id)`          | `['nft', id]`                                             | CAT-4                             |
| `qk.nft.related(id)`         | `['nft', id, 'related']`                                  | CAT-5                             |
| `qk.favorites(U)`            | `['user', U, 'favorites']`                                | FAV-1                             |
| `qk.cart(owner)`             | `[...owner, 'cart']`                                      | CART-1                            |
| `qk.quote(owner, p)`         | `[...owner, 'quote', { cartVersion, network, walletId }]` | QUOTE-1 (POST usado como leitura) |
| `qk.orders.detail(U, id)`    | `['user', U, 'orders', id]`                               | ORD-2                             |
| `qk.orders.list(U, f)`       | `['user', U, 'orders', { status, txHash }]`               | ORD-3                             |
| `qk.profile(U)`              | `['user', U, 'profile']`                                  | PRF-1                             |
| `qk.wallets(U)`              | `['user', U, 'wallets']`                                  | WAL-1                             |
| `qk.walletConnection(U, id)` | `['user', U, 'wallet-connection', id]`                    | WC-2                              |

`NormalizedCatalogQuery`: padrões removidos, arrays ordenados e deduplicados, `q` trimado. A mesma normalização gera a URL, então URLs equivalentes compartilham cache.

## 7. Cache, retry e invalidação

Padrões do `QueryClient`: `staleTime` 30 s, `gcTime` 5 min, `refetchOnWindowFocus: true`;
`retry` (`shouldRetry` em `src/lib/query-client.ts`): até 2 vezes apenas para falhas transitórias, isto é, `NETWORK_ERROR`, `TIMEOUT` e os status 408, 429, 500, 502, 503 e 504; nunca para outros 4xx, `ABORTED`, `SCHEMA_MISMATCH` nem erros `unknown`. Mutations não repetem (`retry: false`);
`retryDelay`: `retryAfterMs` se houver (limitado a 30 s), senão `min(500 × 2^n, 8000) + jitter(0–250 ms)`. Timeout Axios 10 000 ms.
Queries com limite próprio (cotação: 1 vez) usam `retry: (n, e) => shouldRetry(n, e, 1)`.

### Queries

| Query                | staleTime  | Retry                      | Atualização / invalidação                                                                                                                                                                                                                                                  |
| -------------------- | ---------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session`            | 5 min      | transitórios; nunca em 401 | refetch no foco; `setQueryData` em login/register; removida no logout/expiração; invalidada após PRF-2/3/4                                                                                                                                                                 |
| `catalog.facets`     | 1 h        | padrão                     | estático (O4)                                                                                                                                                                                                                                                              |
| `catalog.highlights` | 5 min      | padrão                     | patch por `nft.updated`                                                                                                                                                                                                                                                    |
| `catalog.list`       | 30 s       | padrão                     | `placeholderData: keepPreviousData`; `signal` aborta obsoletas; patch por `nft.updated` + `invalidate(refetchType:'none')`; reconexão invalida as ativas                                                                                                                   |
| `nft.detail`         | 30 s       | nunca em 404               | patch por `nft.updated` (version guard); reconexão                                                                                                                                                                                                                         |
| `nft.related`        | 5 min      | padrão                     | —                                                                                                                                                                                                                                                                          |
| `favorites`          | 60 s       | padrão                     | otimista (abaixo)                                                                                                                                                                                                                                                          |
| `cart`               | 0          | padrão                     | `setQueryData` com a resposta das mutations; invalidado por `nft.updated` de NFT presente no carrinho, `order.updated` terminal, merge, reconexão; refetch no foco                                                                                                         |
| `quote`              | `Infinity` | 1 vez, só transitórios     | nova key quando `cartVersion`/`network`/`walletId` mudam; invalidada por `nft.updated` de NFT do carrinho, mutação de cupom, reconexão; refetch agendado em `expiresAt`; semeada com `details.quote` de `QUOTE_STALE`; **congelada** enquanto a tentativa está `submitted` |
| `orders.detail`      | 0          | padrão; nunca em 403/404   | `setQueryData` por `order.updated`; `refetchInterval` 3000 ms **somente** se `pending` e socket desconectado; reconexão invalida pendentes                                                                                                                                 |
| `orders.list`        | 30 s       | padrão                     | invalidada por `order.updated`                                                                                                                                                                                                                                             |
| `profile`, `wallets` | 5 min      | padrão                     | `setQueryData` com a resposta das mutations                                                                                                                                                                                                                                |
| `walletConnection`   | 0          | padrão                     | `setQueryData` por `wallet.disconnected`                                                                                                                                                                                                                                   |

### Mutations

Mutations não fazem retry automático, exceto `POST /orders` (abaixo).

| Mutation                  | Estratégia                                       | Sucesso                                                                             | Falha                                                                                                           |
| ------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Favoritar / desfavoritar  | **Otimista**: `cancelQueries` → snapshot → patch | `setQueryData` com `Favorites`                                                      | rollback do snapshot + toast + anúncio; `onSettled` invalida                                                    |
| Itens do carrinho, cupom  | Pessimista (depende de estoque/servidor)         | `setQueryData(cart)`; quote muda de key via `cartVersion`                           | erro inline (`QUANTITY_EXCEEDS_AVAILABLE` ajusta o stepper)                                                     |
| Merge                     | Após login                                       | `setQueryData` do carrinho do usuário; remove o do visitante; anuncia `adjustments` | carrinho do visitante permanece; retry na próxima sessão                                                        |
| Conectar carteira         | Pessimista                                       | `setQueryData(walletConnection)`                                                    | `WALLET_REJECTED` → mensagem + nova tentativa                                                                   |
| Criar pedido              | Pessimista; botão desabilitado durante envio     | `setQueryData(order)`; grava `orderId` na tentativa; navega para `/orders/$id`      | retry ≤ 2 em `TIMEOUT`/`NETWORK_ERROR`/503 com **mesma chave e corpo**; depois "Tentar novamente" (mesma chave) |
| Perfil, avatar, carteiras | Pessimista                                       | `setQueryData`; invalida `session` (nome/avatar no header)                          | `fieldErrors` → campos                                                                                          |
| Senha                     | Pessimista                                       | toast; formulário limpo                                                             | `fieldErrors`                                                                                                   |
| Login / registro / logout | §8                                               | §8                                                                                  | §8                                                                                                              |

### Efeitos de eventos

| Evento                | Efeito no cache                                                                                                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nft.updated`         | Substitui campos mutáveis em `nft.detail`, itens de `catalog.list` e `catalog.highlights` com `version` menor; se o NFT está no carrinho: invalida `cart` e `quote`, anuncia "Preço/disponibilidade de X mudou" |
| `order.updated`       | `setQueryData(orders.detail)`; se terminal: invalida `cart` e `orders.list`, toast/anúncio uma única vez                                                                                                        |
| `wallet.disconnected` | Atualiza `walletConnection`; checkout mostra "Carteira desconectada" e exige reconexão                                                                                                                          |
| Reconexão do socket   | Invalida `catalog.list` ativas, `nft.detail` ativo, `cart`, `quote`, `orders` pendentes, `walletConnection`                                                                                                     |

## 8. Política de sessão

| Aspecto                | Política                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Armazenamento          | `localStorage['kurio:session'] = { token, userId, expiresAt }`. Trade-off de mock documentado (XSS poderia ler o token; backend real usaria cookie httpOnly).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Boot                   | Se houver token: `GET /auth/session` antes de liberar qualquer rota (o `beforeLoad` da raiz espera `session.ready()`); 401 → limpa e segue como visitante. Token já vencido localmente (`expiresAt`) → limpa sem consultar o servidor e marca `endReason: 'expired'`. Visitante (sem sessão guardada) também abre o socket de visitante no boot (`nft.updated` chega a ele, contracts §6). **Falha transitória** (só rede fora, timeout e 5xx/408/429, `isTransientError`; qualquer outra falha invalida a sessão guardada): a sessão guardada é mantida (não deslogamos quem está só offline) e o primeiro 401 real dispara a expiração. Merge de carrinho pendente é refeito aqui.                                                                                                                                                                                 |
| TTL                    | 60 min, não deslizante; sem refresh token. Expiração detectada pelo próximo request ou pelo refetch de `session` no foco.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Guards                 | `beforeLoad` das rotas privadas (`requireAuth`): espera o boot, **pergunta ao servidor** (`GET /auth/session`, `staleTime: 0`) para perceber uma expiração já na navegação e, sem sessão, `redirect({ to: '/login', search: { redirect, reason } })` (`reason=expired` se a sessão expirou). A revalidação não tem retry (`retry: false`: um servidor lento não segura a navegação por 30 s) e não roda em pré-carga por hover/foco (`preload`). Falha transitória na revalidação não derruba a navegação. `requireGuest` em `/login` e `/register`: quem já entrou vai para o `redirect` saneado.                                                                                                                                                                                                                                                                   |
| Expiração (401)        | 1) `cancelQueries` e `removeQueries(['user', U])`; 2) limpa token; 3) destrói socket e recria como visitante; 4) navega para `/login?redirect=<rota atual>&reason=expired`; 5) mantém o rascunho de checkout em `sessionStorage['kurio:checkout:<U>']`. Em **rota pública** não há redirecionamento: só o toast "Sua sessão expirou." e o usuário segue como visitante (o item 4 vale só para rota com `staticData.requiresAuth`, S7-a). Se a expiração acontece **durante** uma navegação para rota privada (o guard revalida), só o guard redireciona: o toast e o `router.invalidate()` são suprimidos com navegação pendente e nas telas de login/cadastro (um único aviso). O evento é idempotente (N respostas 401 → uma limpeza, um aviso) e ignora tokens que não são o atual. Um timer em `expiresAt` expira a sessão mesmo sem nenhum request.             |
| Retomada               | Login com o mesmo `U` → volta ao `redirect` e restaura o rascunho e a tentativa (mesma chave). Usuário diferente → descarta o rascunho de `U`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Login / registro       | `setQueryData(session)`; recria o socket autenticado (o token só vai para a origem da página ou da API; um `VITE_SOCKET_URL` de terceiros conecta como visitante); `POST /cart/merge` com o `guestId` (que segue em `X-Guest-Id` enquanto há sessão); ajustes de estoque viram um toast. **Merge que falha não falha o login**: o carrinho de visitante fica no servidor, `localStorage['kurio:mergePending'] = { userId }` é gravado e o merge é refeito no próximo boot com a mesma sessão (S7-d). Login, cadastro, logout e boot são serializados; um contador de época descarta respostas tardias (a resposta atrasada de A nunca grava no B). Um login que termina depois de o diálogo ter sido dispensado vale (a sessão existe), mas não navega nem avisa. A intenção pendente (D2) é gravada e aplicada pelo detalhe do NFT (Passo 9, `features/favorites`). |
| Logout                 | `POST /auth/logout` com o Bearer capturado (falha ignorada) → **local primeiro**: o estado vira visitante na hora e a revogação sai em segundo plano com o token capturado (a UI não espera a rede; segundo clique é ignorado); mesma limpeza da expiração, mas **descartando** o rascunho e a intenção, + novo `guestId` (carrinho visitante vazio) e `mergePending` apagado → `/`. A limpeza vira o estado para visitante de forma síncrona, depois cancela e remove `['user', U]` e `['session']` (nunca `queryClient.clear()`: o catálogo público fica).                                                                                                                                                                                                                                                                                                         |
| Troca de usuário       | Logout implícito do anterior antes de aplicar a nova sessão (`teardown('switch')`): queries de `['user', A]` canceladas e removidas, socket de A fechado (sem listeners) e o de B criado uma vez com o token de B; rascunho e intenção de A descartados. Login do mesmo usuário (retomada após expiração) mantém o rascunho; outro usuário o descarta.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Intenção pendente (D2) | `sessionStorage['kurio:intent'] = { type: 'favorite', nftId, redirect }`; lida e apagada uma vez pelo detalhe do NFT (`useApplyPendingFavorite`), que a aplica se houver usuário, o NFT for o da página e o endereço atual for o `redirect`; descartada se o login for cancelado ou vier de outro fluxo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Senhas                 | Nunca persistidas no cliente; mock guarda PBKDF2-SHA-256 com salt.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

Chaves de armazenamento do cliente: `kurio:session`, `kurio:guestId`, `kurio:mergePending` (localStorage);
`kurio:checkout:<userId>`, `kurio:intent` (sessionStorage). Leitura e escrita passam por `src/lib/storage.ts` (`createJsonStore`: nunca lança; JSON corrompido ou fora do schema é apagado). Do mock: `kurio-mock:db:v1`, `kurio-mock:scenarios`.

## 9. Estado do carrinho

| Aspecto                  | Política                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fonte da verdade         | Servidor. Sem store cliente duplicando o carrinho; o cache Query é a única cópia.                                                                                                                                                                                                                                                                                                                                                                                                  |
| Dono                     | Usuário (Bearer) ou visitante (`X-Guest-Id`, uuid em `localStorage`).                                                                                                                                                                                                                                                                                                                                                                                                              |
| Totais                   | Sempre da cotação (`POST /quotes`); o cliente só formata.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Refresh                  | Carrinho reconstruído do servidor (mock persistido).                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Login                    | Merge do visitante no usuário; ajustes anunciados no live region.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Logout                   | `guestId` rotacionado; o carrinho do usuário fica no servidor para o próximo login.                                                                                                                                                                                                                                                                                                                                                                                                |
| Tempo real               | `nft.updated` de NFT presente → refetch de carrinho e cotação, aviso inline por linha (`PRICE_CHANGED`, `OUT_OF_STOCK`…) e anúncio. Linhas nunca são removidas silenciosamente.                                                                                                                                                                                                                                                                                                    |
| Redes (D1)               | Carrinho pode misturar redes; a cotação marca `CHAIN_MISMATCH` e o checkout fica bloqueado com aviso claro.                                                                                                                                                                                                                                                                                                                                                                        |
| Pedido pendente          | Linhas do pedido ficam travadas (`lockedByOrderId`, "Em processamento"). Confirmado → subtrai só as quantidades compradas; recusado → carrinho intacto.                                                                                                                                                                                                                                                                                                                            |
| Implementação (Passo 11) | `features/cart`: `useCart` (CART-1, `staleTime` 0), `useQuote` (QUOTE-1 sem carteira/rede na página do carrinho, key por `cartVersion`, `keepPreviousData`: a cotação anterior fica esmaecida e `aria-busy` até a nova chegar), `useCartActions` (CART-3/4/5/6 pessimistas, `setQueryData` com a resposta, dono conferido antes de gravar, S7-o). O badge do cabeçalho e da tab bar vem de `Cart.itemCount` (`useCartCount`): sem carrinho carregado, sem badge.                   |
| Avisos ao vivo           | Um `nft.updated` de NFT do carrinho invalida carrinho e cotações (redutor, Passo 10). A tela compara cada leitura nova com a anterior do mesmo dono (`diffCarts`: só preço atual e estoque, nunca a quantidade do usuário) e mostra o aviso num `role="status"` `aria-live="polite"` sempre montado, além das pendências por linha do servidor (`CartItem.issues`, com ícone e texto). Preço e estoque não mudam `cartVersion`, então o aviso também invalida as cotações do dono. |
| "Conectar e finalizar"   | Link para `/checkout` só se há linhas e nenhuma pendência `blocking` na cotação (`canProceed`); `WALLET_REQUIRED` é `info` e não bloqueia (a carteira é escolhida no checkout). Carrinho com redes misturadas mostra a mensagem de `CHAIN_MISMATCH` e o botão desabilitado.                                                                                                                                                                                                        |
| Erros                    | Cupom: `COUPON_INVALID`/`COUPON_EXPIRED`/`COUPON_MIN_SUBTOTAL` aparecem no campo (`aria-invalid`, `aria-describedby`, `role="alert"`); estoque, linha travada ou removida mostram a mensagem na linha e relêem o carrinho.                                                                                                                                                                                                                                                         |

## 10. Checkout e máquina de estados

```mermaid
stateDiagram-v2
  [*] --> editing
  editing --> quoting: Revisar
  quoting --> review: quote ok (nova chave)
  quoting --> editing: issues bloqueantes
  review --> quoting: nft.updated / expiresAt / troca de carteira ou rede
  review --> submitting: Confirmar compra (state=submitted)
  submitting --> submitting: TIMEOUT/rede/503 → retry com mesma chave
  submitting --> review: QUOTE_STALE / QUOTE_EXPIRED → nova cotação, reconfirmação
  submitting --> reconnect: WALLET_DISCONNECTED
  reconnect --> submitting: reconectou (mesma chave)
  submitting --> login: 401 (rascunho preservado)
  login --> submitting: mesmo usuário (mesma chave)
  submitting --> pending: 201 / 200 replay
  pending --> confirmed: order.updated / GET
  pending --> declined: order.updated / GET
  confirmed --> [*]
  declined --> [*]
```

- **Revisão**: mostra linhas, subtotal, desconto, taxa e total da cotação. Mudança de `hash` exige nova confirmação explícita, com as diferenças destacadas; mudança só de `id` troca a cotação em silêncio.
- **Pedido** (`pending → confirmed | declined`): terminais nunca regridem (version guard + flag de efeito aplicado).
- `/orders/$orderId`: `pending` → status "Aguardando confirmação" (sobrevive a refresh/reconexão); `confirmed` → recibo do snapshot; `declined` → motivo + volta ao carrinho preservado.
- Recuperação após refresh: a tentativa em `sessionStorage` (§5.1 de contracts) e `GET /orders?status=pending`.
- Campos de carteira no checkout: travados quando vêm de uma carteira cadastrada, editáveis sem carteira cadastrada ou com "Usar outra carteira?" (carteira avulsa, D4/D5).

### Implementação (Passos 12 e 13)

- **Rascunho** (`features/checkout/draft.ts`): `sessionStorage['kurio:checkout:<userId>'] = { version, form, walletId, useOther, attempt }`, validado por Zod (corrompido = apagado). O gerenciador de sessão o apaga em logout/troca de usuário; uma expiração o mantém.
- **Tentativa** (`attempt.ts`, contracts §5.1): `{ idempotencyKey, quoteId, quoteHash, state, orderId, request }`. Chave nova só quando o `quoteId` muda em `review` (ou depois de `resolved`); `submitted` congela chave e corpo (`request`, que inclui o `connectionId`). Um `nft.updated` não gera chave nova.
- **Confirmar** (`use-checkout.ts`): valida o formulário (foco no primeiro campo inválido) → `beginAttempt` → reaproveita a conexão se está `connected` na mesma `walletKey`, senão WC-1 → congela e grava a tentativa → `runSubmission`. Um ref impede o segundo clique no mesmo tick (duplo clique = um pedido); o botão fica desabilitado e `aria-busy` durante o envio.
- **Envio** (`submit.ts`, sem React): timeout, rede e 503 repetem até 2 vezes com a mesma chave e o mesmo corpo (pausa 400 ms × n); `WALLET_DISCONNECTED`/`CONNECTION_NOT_FOUND` reconectam uma vez e reenviam com a mesma chave (o `connectionId` não entra no `bodyHash`); `QUOTE_STALE` traz a cotação nova (vira a da tela), `QUOTE_EXPIRED`/`QUOTE_PARAMS_MISMATCH`/`IDEMPOTENCY_KEY_REUSED` pedem nova cotação; `QUOTE_NOT_PURCHASABLE`/`CHAIN_MISMATCH` mostram os bloqueios; 400 devolve `fieldErrors` aos campos; 401 deixa a tentativa congelada para o módulo de sessão levar ao login. Esgotadas as tentativas, "Tentar novamente" reenvia o mesmo corpo com a mesma chave.
- **Revisão** (`use-quote-review.ts`): a primeira cotação de uma rede/carteira é aceita em silêncio; depois, uma cotação da mesma rede e carteira com `hash` diferente só vale após "Aceitar novos valores" (lista as diferenças); só `id` novo troca em silêncio. A cotação vence em `expiresAt` (refetch agendado) e fica congelada durante o envio.
- **Recuperação**: com uma tentativa `submitted` no rascunho, a montagem reenvia o corpo congelado com a mesma chave (replay ou criação) ou, havendo `orderId`, faz `GET /orders/:id`. Se o carrinho só tem linhas travadas e há pedido `pending` (`GET /orders?status=pending`), `/checkout` redireciona ao pedido; com pedido pendente e itens livres mostra um aviso com o link.
- **Pedido** (`features/orders`): `useOrder` = ORD-2 com `refetchInterval` de 3 s só se `pending` e `useRealtimeStatus() !== 'connected'`; ao virar terminal relê carrinho, cotações e listas. `/orders/$orderId`: `confirmed` → recibo do snapshot (diálogo sobre a página no desktop, página no mobile); `pending` → "Aguardando confirmação"; `declined` → motivo, "Voltar ao carrinho" e "Tentar novamente"; 403 → "Você não tem permissão para ver este pedido" (sem dados); 404 → página 404.
- **Carteira**: com carteira cadastrada (a principal por padrão) os campos vêm dela e ficam somente leitura; "Usar outra carteira?" esvazia os campos e o pedido vai como `oneOff` (D5, não salva). Sem carteira cadastrada o formulário já é avulso. O botão "Confirmar compra" fica ativo com o formulário incompleto: o clique valida e leva o foco ao campo.

## 11. Reconciliação em tempo real

| Preocupação     | Mecanismo                                                                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duplicatas      | LRU de `eventId` (500 entradas), único por cliente (`src/realtime/event-guard.ts`); evento descartado por endereço não consome o id                                           |
| Eventos antigos | `version ≤ max(cache.version, lastSeen[resource])` → descarta; o mapa `lastSeen` sobrevive ao GC do cache                                                                     |
| Payload         | `nft.updated` traz o snapshot completo dos campos mutáveis: aplicar é substituir, então lacunas de versão não corrompem estado                                                |
| Efeitos         | Toast/anúncio uma vez por `(resource, version)`; pedidos terminais têm flag "efeito aplicado"                                                                                 |
| Reconexão       | `connect` após queda → invalida recursos ativos (§7); a REST é a verdade                                                                                                      |
| Isolamento      | Socket recriado em login/logout/troca; eventos privados checam `envelope.userId === sessão atual` e o id de geração do socket; queries antigas canceladas antes               |
| Ciclo de vida   | O socket é do módulo de sessão (`SocketManager`); `RealtimeProvider` só registra listeners no socket atual (effect com cleanup, `socket.off`) e nunca abre nem fecha conexões |
| Fallback        | Pedido `pending` com socket desconectado faz polling de 3 s até reconectar ou ficar terminal                                                                                  |

### Camada de tempo real (Passo 10)

`src/realtime/`: `controller.ts` (liga ao `SocketManager`, valida, deduplica, confere dono e socket), `reducer.ts` + `nft-patch.ts` (patches puros por cópia em cache), `reconcile.ts` (reconexão), `announce.ts` (aviso no Toaster, região `aria-live`), `RealtimeProvider.tsx` (efeito com cleanup, idempotente sob StrictMode).

- Ordem de aceitação (contracts §6): schema Zod → `eventId` visto → evento privado de outro usuário, de visitante ou de socket que já não é o atual (geração) → versão. Cada cópia confere a PRÓPRIA versão (`item.version < event.version`): um item de lista antigo ainda recebe o patch mesmo que o detalhe esteja adiante; sem mudança o patch devolve a mesma referência e nada é gravado.
- `nft.updated` faz patch em `nft.detail`, `catalog.list` (todas as chaves), `catalog.highlights` e `nft.related`; as listas ficam marcadas como velhas (`refetchType: 'none'`) porque o item pode ter mudado de posição ou filtro. Carrinhos (usuário e visitante) com o NFT numa versão anterior ao evento são invalidados junto com as cotações do dono.
- Aviso só se o detalhe do NFT tem observador ativo (a tela está sendo vista) e o patch mudou o cache; o `id` do aviso é `nft:<id>:<version>` (ou `order:<id>:<status>`), então repetir o fato atualiza o mesmo toast.
- Reconexão (`connect` depois da primeira): invalida listas, destaques, NFTs, carrinho e cotações do dono atual (e do visitante), conexões de carteira, listas de pedidos e só pedidos `pending`. `invalidateQueries` refaz o fetch das ativas; as demais buscam no próximo uso. Nada é anunciado na reconciliação.
- Trocar de socket (login, logout, troca, expiração) descarta as versões privadas lembradas e remove os listeners do socket anterior.
- `<html data-realtime="connected|connecting|disconnected">` espelha o estado da conexão (sinal para o e2e e para depuração).
- O transporte `websocket` do engine.io guarda `globalThis.WebSocket` quando o módulo é avaliado, antes de o MSW trocá-lo no build de demo; `LateBoundWebSocket` (`socket.ts`) resolve o construtor a cada conexão.

## 12. Dinheiro

- Transporte: `DecimalString` em ETH. Nunca `number`, nem `parseFloat`.
- `src/lib/money.ts`: `parse(DecimalString) → bigint wei`, `format`, `add`, `sub`, `mulInt`, `percentFloor`, `compare`; mesmo módulo no mock.
- Exibição: mínimo 2 e máximo 6 casas, zeros finais removidos, arredondamento half-even; a seed garante que os valores da cotação caibam em 6 casas, então os valores exibidos somam exatamente.
- Quantidades são inteiras e validadas.
- Testes unitários: `0.1 + 0.2 = 0.3`, entradas com 18 casas, floor de desconto.

## 13. Mocks: MSW, Socket.IO, transporte e limitações

| Tema                  | Decisão / limitação                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REST                  | Service Worker MSW (`public/mockServiceWorker.js`); `await worker.start()` antes do primeiro render e da criação do socket.                                                                                                                                                                                                                                                                                           |
| Socket.IO             | `ws.link('*')` do MSW intercepta a classe `WebSocket` **na página** (não no Service Worker, nem o tráfego de rede real); `@mswjs/socket.io-binding@0.2.0` fala engine.io/socket.io por cima dela. **Só `transports: ['websocket']`**: long-polling seria HTTP e não é suportado. O servidor (`src/mocks/socket/`) filtra o caminho `/socket.io/` e repassa os demais WebSockets (HMR do Vite) com `server.connect()`. |
| Salas                 | Emuladas no servidor mock (`rooms.ts`): sem adapter e sem `socket.join`. Evento público (`nft.updated`) vai a todos os sockets; `order.updated` e `wallet.disconnected` só aos sockets cujo token ainda é uma sessão válida do dono (reavaliado a cada entrega: expirar a sessão rebaixa o socket a visitante, sem derrubá-lo). Eventos privados nunca cruzam usuários.                                               |
| Recuperação de estado | Sem connection state recovery do Socket.IO e sem buffer: eventos emitidos com o cliente fora do ar se perdem e a reconciliação é via REST (by design). Só o **último** envelope fica em memória, para o MOCK-7.                                                                                                                                                                                                       |
| Handshake e `sid`     | A binding responde ao engine.io (`0{...}`) e ao `40` por conta própria; o servidor lê o `auth` do pacote CONNECT cru (`handshake.ts`). Token válido → usuário; ausente, inválido ou expirado → visitante. Todos os sockets recebem o mesmo `sid` (`test`) da binding, e só o namespace `/` existe.                                                                                                                    |
| Heartbeat             | A binding não envia pings: o servidor manda `2` a cada 20 s (abaixo dos 25 s anunciados) e ignora o `3`; sem isso o cliente cairia por `ping timeout` após 30 s.                                                                                                                                                                                                                                                      |
| Queda e reconexão     | MOCK-9 fecha os sockets (código 1001, o cliente vê `transport close` e reconecta sozinho) e, com `blockReconnectMs`, recusa novas conexões no período; `offline` faz o mesmo enquanto ativo; MOCK-1 fecha os sockets e zera o bloqueio. Recusar = evento `error` + `close` 1013 na página (só o `error` faz o engine.io-client agendar a nova tentativa), com 50 ms de atraso.                                        |
| Multi-aba             | Cada aba tem seu próprio "servidor" mock (o `WebSocket` interceptado é o da aba): eventos de uma aba não chegam à outra, e o DB é compartilhado via `localStorage` sem sincronização ao vivo. Limitação documentada.                                                                                                                                                                                                  |
| Relógio               | O mock usa `Date.now()`/`setTimeout` da página; `page.clock` controla sessão, TTL de cotação, liquidação e latência. Um `page.clock.fastForward` grande (> 30 s) pode estourar o `ping timeout` do engine.io uma vez (reconexão espúria do socket); prefira avanços curtos ou reconcilie após a reconexão.                                                                                                            |
| Determinismo          | Seed com PRNG fixo, `SEED_EPOCH` constante, latências fixas ou PRNG; reset restaura a seed byte a byte.                                                                                                                                                                                                                                                                                                               |
| Deploy                | Mocks ligados no build de demo; `vercel.json` reescreve rotas SPA para `index.html`, excluindo `/api/*`, `/mockServiceWorker.js` e assets. Fora do build de demo, o `vite.config.ts` remove `mockServiceWorker.js` do `dist` (`closeBundle`).                                                                                                                                                                         |
| Controle              | `/__mock/*` + `window.__mock` + painel de cenários; todos agem no servidor mock (contracts §7). Sockets: MOCK-7/8/9 por HTTP e `window.__mock.duplicateLast/staleNft/disconnectSockets`; `window.__mock.emitEvent(envelope)` (só janela) entrega um envelope válido a quem de direito.                                                                                                                                |
| Testes do transporte  | Vitest: `socket.io-client` real em `transports: ['websocket']` através do `msw/node`. O build Node do `engine.io-client` usa o pacote `ws` (que o MSW não vê), então `vite.config.ts` o inlina e troca `ws` por `src/test/ws-global.ts`, que delega à classe global `WebSocket` como o navegador faz. Playwright: o bundle UMD do cliente é injetado na página do build de demo (`e2e/socket.spec.ts`).               |

### Servidor mock (Passo 5): `src/mocks/`

`createMockApp({ storage, latency, avatarEncoder })` monta DB, lock, cenários, controle e handlers; `browser.ts` o liga ao `localStorage` e ao `setupWorker`, e os testes o ligam ao `msw/node` (`src/mocks/test/server.ts`, latência `none`). `enable.ts` sobe o worker, ativa `?scenario=` (e remove o parâmetro da URL com `history.replaceState`, para recarregar não rearmar one-shots), reagenda timers e só então publica `window.__mock` com `ready: true`.

| Peça                   | Como funciona                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DB                     | Estado JSON único (`kurio-mock:db:v1`, `schemaVersion` + `seedVersion`; outra versão ou JSON ruim → reseed). `transaction(fn)` clona, executa e troca a referência; exceção descarta o rascunho. `reset()` regrava `buildSeed()` byte a byte e incrementa a `generation`, que anula timers antigos. Cota cheia: um `console.warn`.                                                                                                                       |
| Barramento de mudanças | Cada transação coleta `DbChange` (`nft`, `order`, `wallet-connection`) e só os publica **depois do commit** (`db.subscribe`). O emissor Socket.IO (`src/mocks/socket/emitter.ts`) assina o barramento: uma mudança, um envelope, com `version` do recurso após a mudança (o mesmo contador do REST). A confirmação de pedido emite só `order` (a razão `sold` de `nft.updated` não é produzida: o estoque já saiu na reserva, O3).                       |
| Lock                   | Mutex assíncrono: todo corpo de rota roda sob ele **depois** da latência. Como o SHA-256 (WebCrypto) é assíncrono, sem o lock duas requisições poderiam intercalar no meio de `POST /orders`; com ele os passos 3–12 de contracts §5.2 são atômicos (mesma chave concorrente → uma criação, um replay). Timers e `window.__mock` também entram no lock.                                                                                                  |
| Liquidação preguiçosa  | `settleAt` e `dropAt` ficam persistidos. No início de cada corpo de rota (sob o lock) `upkeep()` liquida pedidos vencidos e derruba conexões vencidas comparando com `Date.now()` (com `settledAt = settleAt`, não "agora"). Timers (`setTimeout`) fazem o mesmo ao vivo e capturam a `generation`; no boot `scheduleAll()` reagenda o que ficou pendente. Um recarregamento no meio dos 3 s nunca perde a liquidação.                                   |
| Cenários               | Registro declarativo (`scenarios/registry.ts`): latência (200 ms padrão; vale o último cenário ativo que opina), bloqueios (`offline` → erro de rede; 5xx; flaky) e `onActivate`. One-shots, contadores e o PRNG de latência persistem em `kurio-mock:scenarios` e são zerados a cada ativação/reset (reprodutível). Comportamentos dentro de handlers consultam o runtime por id (`catalog-empty`, `price-changed`, `payment-*`, `wallet-disconnect`…). |
| Fixture Playwright     | `e2e/fixtures/mock.ts`: o Service Worker só intercepta a página, então reset, cenários e controle usam `page.evaluate(fetch('/api/__mock/…'))` depois de `window.__mock.ready`. A opção `scenarios` (`test.use`) é aplicada em cada teste; ids e `PUBLIC_FIXTURES` são importados de `src/mocks` por caminho relativo. `page.clock.pauseAt` congela o `delay()` do MSW: use `fastForward`/`runFor`. O Playwright roda no build `pnpm build:demo`.        |
| Limitações             | Avatar: codificador injetado (canvas/WebP no navegador, stub nos testes); multipart é lido por um parser próprio (`util/multipart.ts`), pois `Request.formData()` do undici falha sob o jsdom. `X-Request-Id` é ecoado; respostas 2xx são validadas pelos schemas só em DEV/teste.                                                                                                                                                                       |

## 14. Acessibilidade

- Semântica: landmarks (`header`, `nav`, `main`, `footer`), headings hierárquicos, listas reais no catálogo.
- Formulários: `<label>` explícito, erros com `aria-describedby` + `aria-invalid`, foco no primeiro inválido ao enviar, mensagens do servidor mapeadas por campo.
- Foco: Dialog/Sheet do shadcn (Radix) com focus trap e retorno de foco; em navegação cliente para outro caminho o foco vai para `#conteudo` (`<main tabindex="-1">`) e o novo título é anunciado em um live region `polite` (`RouteAnnouncer`); o live region é esvaziado e preenchido no frame seguinte, então títulos idênticos em páginas consecutivas são anunciados de novo; nada acontece no primeiro carregamento nem em mudanças só de hash/search. O menu mobile (Sheet) devolve o foco ao botão quando o link escolhido aponta para o caminho atual (só hash, ou mesma página), pois nesse caso o `RouteAnnouncer` não age; para outro caminho o foco fica com o `RouteAnnouncer`.
- Foco não encoberto (WCAG 2.4.11): `html` reserva `scroll-padding-bottom` igual à altura da tab bar fixa (+ área segura) abaixo de `md`, e 0 a partir de `md`; verificado em e2e com Tab real pelo rodapé em 390 px.
- Landmarks de navegação com nomes distintos: "Seções do site" (cabeçalho), "Menu principal" (Sheet mobile) e "Navegação rápida" (tab bar).
- Live regions de formulário (newsletter) ficam montados desde o primeiro render (`role="alert"` para o erro, `role="status"` para o aviso) e só o texto muda; vazios não ocupam espaço.
- Erros de rota: `RouteError` registra o erro com `console.error` (`[route-error]`) e mostra texto neutro, sem detalhes técnicos; 404 e erro compartilham os tokens tipográficos (`feedback-styles.ts`).
- Toasts: rótulo da região "Notificações" sem dica de atalho; botão de fechar "Fechar notificação" (preservado mesmo com `toastOptions` do chamador); erros usam `notifyError` (8 s, contra 4 s dos demais).
- Feedback: um live region `polite` para mutations e eventos de tempo real; `assertive` só para falhas de pagamento ou sessão.
- Estado não depende só de cor (ícone + texto em issues, edições desabilitadas com motivo).
- Skeletons com dimensões fixas (sem CLS) e shimmer desligado com `prefers-reduced-motion`.
- Galeria e stepper operáveis por teclado; foco visível com token de anel do tema.
- Verificação: `@axe-core/playwright` sem violações serious/critical; zoom 200 % sem perda de conteúdo.

## 15. Resultados Lighthouse

Medianas de 3 execuções por página e perfil, sobre o **build de demonstração** (`vite build --mode mocks`, servido por `vite preview`, cenário `default`, MSW e Service Worker ligados, imagens e fontes reais, sem simplificação para pontuar). Config: [`lighthouserc.cjs`](lighthouserc.cjs); orquestração e medianas: [`scripts/lighthouse.mjs`](scripts/lighthouse.mjs) (`pnpm lhci`). Relatórios HTML/JSON de cada execução, `manifest.json` e [`summary.md`](reports/lighthouse/summary.md)/`summary.json` em `reports/lighthouse/{mobile,desktop}/`.

| Perfil  | Página         | Perf | A11y |  BP | SEO | LCP (ms) |   CLS | TBT (ms) |
| ------- | -------------- | ---: | ---: | --: | --: | -------: | ----: | -------: |
| mobile  | `/`            |   70 |   96 | 100 | 100 |     5082 |     0 |      279 |
| mobile  | `/nft/nft_001` |   61 |   96 | 100 | 100 |     5047 |     0 |      614 |
| desktop | `/`            |   96 |   97 | 100 | 100 |     1291 | 0.001 |        9 |
| desktop | `/nft/nft_001` |   96 |   97 | 100 | 100 |     1370 |     0 |        0 |

**Ambiente.** Lighthouse 13.6.0 (`@lhci/cli` 0.16.1), HeadlessChrome 158, Windows 11, AMD Ryzen 5 5600GT (12 threads), 16 GB, Node 25.2.1; throttling padrão do Lighthouse (mobile: Moto G Power emulado, CPU 4x, 4G lenta; desktop: preset `desktop`). A máquina também rodava outros processos de desenvolvimento: a nota de Performance mobile oscila de 61 a 74 entre execuções, o que dá a ordem de grandeza do ruído.

**Metas do desafio** (Perf ≥ 90, A11y ≥ 95, BP ≥ 95, SEO ≥ 90): atendidas no desktop em todas as categorias, e em A11y/BP/SEO também no mobile. **Performance mobile não atinge 90** (61 a 74). Causas e justificativa:

- O LCP mobile (~5 s) é atraso de renderização, não de rede: com CPU 4x mais lenta, o navegador baixa e executa o bundle principal (~350 kB) **e o chunk do MSW (`browser-*.js`, ~190 kB, 42 % sem uso na página)**, registra o Service Worker, inicia o mock e só então renderiza (o app espera `worker.start()` antes do primeiro render, por contrato do build de demonstração). O `pnpm build` de produção (sem mocks) não carrega esse chunk. O desafio exige auditar o build com mocks e proíbe simplificações exclusivas para pontuar, então o custo permanece e está registrado aqui.
- FCP/LCP ainda pagam o CSS bloqueante (~88 kB, 17 kB gzip) e a cadeia CSS → fontes; as três fontes latinas críticas são pré-carregadas (ver abaixo).
- TBT mobile (280 a 610 ms) vem do mesmo trabalho de inicialização (MSW + hidratação do roteador) em CPU 4x.
- Próximos passos se houver tempo: carregar o MSW em paralelo ao bundle do app (`modulepreload` do chunk), dividir mais o bundle principal e adiar o Socket.IO para depois do primeiro render.

**Correções feitas a partir da auditoria (sem mudar o visual):**

1. `public/robots.txt` (permite tudo); `index.html` já tinha `description`, `lang`, `viewport` e `theme-color` (SEO 100).
2. Plugin `kurio:preload-critical-fonts` em `vite.config.ts`: `<link rel="preload" as="font">` das três fontes latinas (400/500/700) lidas do `bundle`, já que os nomes têm hash.
3. CLS do detalhe no desktop (0,22, o rodapé saltava quando o conteúdo substituía o skeleton): `DetailSkeleton` reserva `lg:min-h-[1300px]` (≈ altura do detalhe carregado). CLS 0 depois.

**Pendências de acessibilidade apontadas pelo Lighthouse (não corrigidas, de propósito):**

- `color-contrast`: texto branco (`#f7f3ec`) sobre o botão primário laranja (`#d28a4c`) do Figma tem razão 2,53:1 (< 4,5:1). A cor é o token do desenho; trocá-la mudaria o visual aprovado, então fica como desvio documentado (a categoria Accessibility ainda marca 96 a 97).
- `label-content-name-mismatch`: o `aria-label` dos cartões do catálogo (`"Nome, 0.08 ETH"`) não contém o texto visível literal (nome e preço em elementos separados). Risco de baixo impacto; mexer no rótulo exige revisar testes de unidade e e2e que dependem dele.

## 16. Desvios do Figma e substituições de assets

| #   | Desvio                                                                                                         | Motivo                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| FG1 | "Código de indicação" e "Nome ENS" obrigatórios no formulário de carteira/checkout (D3)                        | Seguimos o Figma, mas é **provável erro do layout**: ambos parecem opcionais em um fluxo real. |
| FG2 | Não existem frames tablet; 768 px derivado do desktop (filtros viram Sheet)                                    | Ausência no arquivo                                                                            |
| FG3 | Sem frames mobile para confirmação, perfil e carteiras; derivados dos padrões mobile de checkout e formulários | Ausência no arquivo                                                                            |
| FG4 | Apenas tema escuro                                                                                             | O design só define o tema escuro                                                               |
| FG5 | Campos de carteira do checkout travados quando há carteira cadastrada (D4)                                     | Brief exige usar carteiras cadastradas; o Figma desenha inputs editáveis                       |
| FG6 | Login social (mobile `70522:3186`) inerte, com aviso de indisponível                                           | Fora do escopo; não pode simular sucesso                                                       |

| FG7 | Cabeçalho desktop com a geometria do Figma (QA visual 1): 69 px, padding superior de 24 px, itens alinhados ao topo, nav entre o logo (160 px) e as ações com `justify-between`, sublinhado de 3 px do item ativo na base. Abaixo de lg o cabeçalho segue flexível (alvos de toque de 40 px via pseudo-elemento, sem mexer no espaçamento) | Fidelidade pixel a pixel; a área de toque continua de 40 px |
| FG8 | Divisor do cabeçalho é uma linha CSS de 1 px em `primary/30`, não o `header-divider.svg` | O SVG tem traço de 0,3 px e `preserveAspectRatio="none"`: esticado a 1 px ficaria 3x mais forte |
| FG9 | Criadores e Aprenda no cabeçalho usam `text-secondary` (Figma: `foreground`) e são texto não interativo com "(em breve)" para leitores de tela | Itens fora do escopo não podem simular funcionalidade; aparência "desabilitada" |
| FG10 | Cor `destructive` (#F2766B) não existe no Figma; adicionada para erros de formulário | AA >= 5,4:1 sobre ink, surface-card, surface-raised e surface-dark |
| FG11 | Tab bar mobile: ícones pintados com `mask` + `currentColor` (os SVGs trazem a cor fixa; o ativo precisa de accent e o inativo de text-secondary) | Estado ativo derivado da rota |
| FG12 | Cabeçalho mobile (< 768 px) com wordmark + botão de menu (Sheet) não existe no Figma; derivado. A tela inicial mobile do Figma não tem cabeçalho: ele é a única diferença visível acima da busca (ocupa a faixa de 40 px que o quadro reserva à barra de status) | Os frames mobile só definem a tab bar; o menu leva a saída da conta e as seções |
| FG13 | Roboto Mono: só subconjuntos latin e latin-ext, pesos 400/500/700 (`@fontsource/roboto-mono@5.3.0`, `font-display: swap`) | pt-BR cabe em latin; evita baixar cirílico/grego/vietnamita |
| FG14 | `--foreground` do shadcn é alias de `--color-text-primary` (#F7F3EC); o Figma tem `color/foreground` (#F5F1EB) separado | Um único hex para o texto da página; a diferença é de 2 pontos por canal, sem efeito de contraste |

| FG15 | Cabeçalho autenticado: nome do usuário + "Sair" no lugar de "Entrar" (também no menu mobile); "Entrar" fora do início carrega `redirect` da página atual | O Figma só desenha o estado de visitante |
| FG16 | O cadastro desktop sobre a home (`9:1022`) é derivado do quadro de entrada (`9:115`) com o texto do cadastro. O título mobile de entrada agora é "Entrar" e o rodapé "Novo na Kurio? Crie uma conta" (exports finais) | Quadro `9:1022` não capturado pelo MCP |
| FG17 | Ícone de senha: `icon-hide.svg` (desktop) / `icon-hide-mobile.svg` (mobile) enquanto oculta; olho aberto (lucide) quando visível, em botão `aria-pressed` | O Figma só desenha o estado oculto |
| FG18 | Divisor entre as abas "Entrar \| Criar conta" em `text-accent` (o coral `#F0805F` não é token); botão do cadastro mobile "Criar perfil" (desktop "Criar conta") | Sem token coral; cópia dos quadros |
| FG19 | Aviso permanente "Login social indisponível nesta demonstração." sob os botões sociais desabilitados (FG6). A camada do diálogo não escurece nem desfoca a página (o Figma não tem véu), mas continua capturando cliques e prendendo o foco; o link do rodapé mobile é sublinhado (no Figma só a cor o distingue) | Sem o aviso o botão pareceria funcionar; o sublinhado evita depender só de cor (WCAG 1.4.1) |
| FG20 | Campo de busca em todas as larguras (`<input id="busca">`); no desktop ele fica na faixa vazia de 96 px entre o banner e o catálogo (o Figma só desenha a busca no mobile) | O brief exige busca e as âncoras `/#busca` (S3-3) precisam existir no desktop |
| FG21 | Não há "trilho de destaques" no Figma: CAT-2 alimenta o banner "NFT EM DESTAQUE" da barra lateral (lg+, nome e preço reais no lugar de "OFERTA LIMITADA", sumindo quando `featured` é `null`) e as obras dos dois banners promocionais (`items[0..1]`); na barra lateral do desktop a caixa de seleção NÃO é desenhada (como no Figma; segue para leitores de tela e teclado) e a linha marcada fica em `text-accent` e sublinhada; no Sheet (sem quadro) a caixa continua visível. O banner mostra o nome real onde o Figma escreve "OFERTA LIMITADA" e o preço vai em uma etiqueta sobre a obra | O contrato não tem oferta nem prazo, e o texto prometeria o que o dado não sustenta; a caixa dá affordance a um multisseletor |
| FG22 | Sem preço antigo riscado e sem ações de hover (carrinho, favorito, lupa) nos cartões | `NftSummary` não tem preço anterior; carrinho e favoritos são dos Passos 9 e 11 |
| FG23 | Sem a etiqueta "RARO"; um cartão sem estoque mostra "Esgotado", vindo de `status` | Nenhum campo do contrato sustenta raridade e inventá-la seria dado falso |
| FG24 | Rótulo da faixa de preço no formatador de §12 (`Preço: 0.02 - 12.30 ETH`, ponto decimal, mínimo 2 casas), não o do Figma (`0,02 - 12,30`); a grade tem 3 colunas a partir de 768 px (o Figma mobile tem 2 escalonadas e o desktop 3) | O próprio Figma mostra os preços dos cartões com ponto (`1.19 ETH`): uma regra só para todo valor em ETH; 768 px é derivado (FG2) |

| FG25 | "Detalhes do NFT" só com dados do contrato (criador, coleção, rede, token, contrato); sem os parágrafos de royalties/IPFS e sem a aba "Avaliações" do Figma; sem o selo de lupa (zoom) na imagem | O contrato não tem esses textos nem lista de avaliações, e inventá-los seria dado falso (S9-m) |
| FG26 | Pílulas de edição em CSS (borda `border`, selecionada `primary`), não os SVG `edition-pill-*`; edição indisponível desabilitada com o motivo em texto | Os SVG são só contornos de largura fixa; o brief exige o motivo (S9-f) |
| FG27 | Detalhe mobile sem cabeçalho, rodapé e tab bar, com a barra de compra fixa; abaixo da folha seguem detalhes e relacionados (o quadro só mostra herói, folha e barra) | Fidelidade ao quadro 15:5536 sem perder conteúdo exigido (S9-d) |
| FG28 | "COMPRAR" (desktop) e "Comprar NFT" (mobile) adicionam ao carrinho real e, se o servidor aceita, abrem `/cart` (Passo 11); o ícone de carrinho do mobile só adiciona | Nada de sucesso falso (S9-h) |
| FG29 | Compartilhar: ícones inertes (`ComingSoon`); estrelas e "avaliações" vêm de `rating` do contrato | Fora do escopo (F5) |
| FG30 | QA visual 1: o catálogo mostra 12 cartões por página (contrato, `DEFAULT_CATALOG_PAGE_SIZE`) contra 9 no quadro; a 4ª fileira e a paginação (6 páginas contra 4) diferem por dado | Mudar o tamanho da página alteraria o contrato e a seed |
| FG31 | QA visual 1: a lista "Rede" usa as contagens do contrato (30/20/14) e a de coleções as da seed (O4), não as do Figma (119/78/86; 33/12/...): os números do quadro são inconsistentes entre si e com os 64 itens | Dado, não layout |
| FG32 | QA visual 1: a faixa de preço usa trilho `primary` dos dois lados das alças (como no Figma); o cartão "RARO" e o preço antigo seguem ausentes (FG22, FG23); o carrinho do cabeçalho só mostra o selo com itens reais (o quadro desenha "6") | Dado real, nunca inventado |
| FG33 | QA visual 1: largura máxima da página de 1440 px (o quadro), centrada; o conteúdo de 1200 px fica dentro. Em 1920 px a casca mede 1440 px em x=240 e o fundo `ink` preenche as laterais. Verificado por `pnpm visual:compare` (teste `max-width-1920`). Abaixo de 1440 px nada muda | Regra do usuário |
| FG34 | QA visual 1: no diálogo de entrada os cantos são retos (quadro `9:115`) e no cadastro têm raio 8; a altura mínima é a do quadro (600 / 656 px) com a barra primária no rodapé | Os dois quadros do Figma divergem |
| FG35 | Carrinho: "Colecionadores também viram" implementada com os relacionados reais (CAT-5, `RelatedSection`) do primeiro item do carrinho; some se o carrinho está vazio ou a busca falha. Lixeira em SVG inline 18x20 e passos em CSS (os SVG do passo do detalhe não servem às pílulas 18x28) | QA visual 2: a seção é barata e honesta com o dado que já existe. A rota a monta, `features/cart` não importa `features/nft` |
| FG36 | Checkout mobile: o quadro `16:748` só mostra a escolha de carteira. Cabeçalho, cartões "Carteira conectada" e cartões de provedor (círculo com a inicial, rádio à direita) seguem o quadro; o formulário do coletor, exigido pelo brief, continua abaixo em uma coluna, com resumo e botão no fim | O quadro mobile omite o formulário; a diferença restante (8,5 %) é essa estrutura |
| FG37 | Recibo: "Ver no Etherscan" não existe (sem rota de explorador, e um link falso seria pior); o hash completo é texto. O ícone "THANK YOU" não é exportável pelo MCP: fica um ícone lucide (`PackageCheck`, 80 px), a arte em CSS/tipografia não seria fiel. O recibo lista as linhas reais do pedido (a seed tem uma; o quadro, três) | Dado e asset, não layout |
| FG38 | QA visual 2: carrinho, pagamento e recibo entram em `pnpm visual:compare` (setup por tela). Diferença contra o quadro: carrinho 12,22 % para 5,75 % (desktop) e 24,96 % para 10,63 % (mobile); pagamento 7,74 % para 2,48 % e 9,00 % para 8,53 %; recibo 2,43 % para 2,21 %. Sobra: nomes, preços e imagens da seed, "ID do token" (sem `tokenId` no carrinho), selo "6" e "Entrar" do cabeçalho, arte THANK YOU | Dado e assets (VQ-3, VQ-15) |
| FG39 | `/cart` e `/checkout`: sem a linha divisória do cabeçalho no desktop e, abaixo de md, sem cabeçalho, rodapé e tab bar (telas cheias como no detalhe do NFT) | Quadros `11:1278`, `16:360`, `16:748` |

| FG39 | Perfil (Passo 14): o quadro `9:1238` mostra os campos vazios e um cabeçalho de visitante ("Entrar"); a tela mostra os dados salvos e o nome (e avatar, se houver) do usuário no cabeçalho, com link para o perfil. Avatar sobe ao escolher o arquivo ("Alterar"), sem esperar "Salvar"; "Salvar" grava dados e senha (opcional) | Dado real e brief (avatar, senha, refresh) |
| FG40 | Carteiras (Passo 14): "Adicionar" da principal só leva o foco ao formulário (ela é única, S14-f); a secundária abre o formulário em "Adicionar" ou espelha a principal em "Igual à carteira principal" (rádio do quadro vira caixa de seleção nativa com o mesmo visual) | Contrato WAL-2/WAL-3: um slot por papel |
| FG41 | Conta no mobile (Passo 14): sem quadro (FG3); a barra lateral "Meu perfil" vira uma faixa horizontal com Dados do perfil, Carteiras e Sair, e os formulários ficam em uma coluna; Atividade, Lista de interesse, Ofertas, Arquivos baixados e Suporte (fora do escopo) só aparecem no desktop como "em breve" | Derivado dos padrões de formulário mobile |

Itens "em breve" usam `opacity-75` sobre essas cores: `text-secondary` a 75 % fica 5,75:1 sobre ink, 5,42:1 sobre card, 5,10:1 sobre raised e 4,83:1 sobre dark; `foreground` a 75 % fica entre 8,1:1 e 9,8:1. **Não** usar `ComingSoon` com o token `secondary` (#B39463), que cai para 3,6–4,2:1 a 75 %.

**Nomes dos utilitários de cor.** Cada token do Figma entra em `@theme` como `--color-<nome>`, e o Tailwind gera os utilitários com o prefixo da propriedade: `--color-text-primary` vira `text-text-primary` (o primeiro `text-` é a propriedade cor-do-texto, o resto é o nome do token `text-primary`), `bg-text-primary`, `border-text-primary`; `--color-ink` vira `bg-ink`; `--color-surface-card` vira `bg-surface-card`. Os papéis do shadcn seguem como `text-foreground`, `bg-primary`, `border-border` etc.; `text-foreground` e `text-text-primary` resolvem para a mesma cor (FG14).

Contraste (WCAG AA, texto >= 4,5:1) verificado para os pares de tokens usados: `text-secondary` #CFB28C sobre ink 9,5, card 8,7, dark 7,4; `secondary` #B39463 (placeholder) sobre ink 6,7, card 6,1, dark 5,2; `text-accent` #E89B55 sobre ink 8,5, card 7,7, dark 6,6; ink sobre `primary` #D28A4C 6,9 (botões). Nenhuma substituição de cor foi necessária.

A preencher no Step 18: ajustes finais de assets e contraste.

## 17. Decisões de UX

| #   | Decisão                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Rede de cada item = rede de pagamento = rede da carteira; caso contrário `CHAIN_MISMATCH` bloqueia o checkout com aviso; taxa depende da rede; preços em ETH.                         |
| D2  | Visitante que favorita → login com intenção pendente → favorito aplicado e anunciado após login; descartado se o login for cancelado ou de outro fluxo.                               |
| O1  | Queda de carteira: evento `wallet.disconnected` **e** 409 `WALLET_DISCONNECTED` no envio.                                                                                             |
| O2  | Link de exploração aponta para `/explorer/tx/$hash`, que declara ser simulação.                                                                                                       |
| O3  | Estoque reservado na criação do pedido, efetivado na confirmação, liberado na recusa; cada mudança emite `nft.updated`.                                                               |
| O4  | Contagens de coleção globais e estáticas (estáveis para regressão visual).                                                                                                            |
| D4  | Checkout: com carteira cadastrada, os campos da carteira vêm dela e ficam travados; sem carteira cadastrada, ficam editáveis. Campos do coletor editáveis, pré-preenchidos do perfil. |
| D5  | "Usar outra carteira?" libera os campos para uma carteira avulsa válida só para este pedido (não é salva); contrato `WalletSelection` (`saved` ou `oneOff`).                          |
| D6  | Linhas de um pedido pendente ficam travadas no carrinho (`CART_ITEM_LOCKED`) até o desfecho.                                                                                          |

| S3-1 | Itens fora do escopo (Criadores, Aprenda, Favoritos na tab bar, entradas editoriais/suporte/atividade do rodapé, redes sociais): **não interativos**, renderizados por `ComingSoon` com três sinais: opacidade 75 % (dica visual que existe em toque, onde `title` não aparece; contraste >= 4,8:1 em todas as superfícies, ver §16), `title="Em breve"` e "(em breve)" para leitores de tela. Redes sociais: imagem decorativa (`alt=""`) + nome em texto sr-only, em vez de `img alt` dentro de lista. Nunca simulam sucesso nem apontam para páginas falsas. |
| S3-2 | Cabeçalho: item ativo derivado da rota (`getActiveNavItem`): Início em `/`, login, cadastro e conta; Mercado em detalhe, carrinho, checkout e pedido (notas do Figma). `aria-current` é decidido pelo layout (`NavLink`), não pelo casamento de caminho do roteador, porque Início, Mercado e Buscar compartilham `/`. |
| S3-3 | Buscar (cabeçalho e botão central da tab bar) é link para `/#busca`; Mercado aponta para `/#catalogo`. Os steps do catálogo (8) devem criar esses âncoras (`id="busca"` no campo de busca, `id="catalogo"` na grade). |
| S3-4 | Contador do carrinho: prop `cartCount`, badge só com inteiro > 0, rótulo "Carrinho, N itens"; acima de 99 o badge mostra "99+" e o rótulo mantém o número exato. O valor virá da query do carrinho (Step 11). |
| S3-5 | Newsletter do rodapé (fora do escopo, brief §3): valida o e-mail (Zod) e responde "Newsletter indisponível nesta demonstração. Seu e-mail não foi enviado."; nunca mostra sucesso. |
| S3-6 | Rodapé: "Meu perfil" -> `/account/profile`; Coleções -> `/?collections=<slug>`; "Lista de interesse" e demais entradas são texto (não existe tela de favoritos na arquitetura). E-mail `mailto:contato@email.com` e telefone `tel:+551140028922` são links reais. |
| S3-7 | (Histórico: `/cart` e `/account/profile` foram tipadas como `string` até existirem; hoje todas são literais, S14-j.) Rotas ficam em `src/lib/paths.ts`; estreitar para literais quando cada rota existir. `login`, `register` e `checkout` já são literais (Passo 7, M6) e `nav.ts`/rodapé usam os tipos de link do TanStack (`NavTarget`). |
| S3-8 | Toaster (Sonner) montado uma vez na raiz, `aria-live="polite"`, rótulo "Notificações" (sem a dica de atalho do Sonner), posicionado acima da tab bar no mobile; toasts de erro via `notifyError` duram 8 s. Falhas críticas (`assertive`) ficam para os steps de pagamento/sessão. |

| S7-a | Expiração em rota pública: só toast "Sua sessão expirou." e segue como visitante; em rota privada (`staticData.requiresAuth`) vai para `/login?redirect=<rota>&reason=expired` (refina o §8). |
| S7-b | Fechar o diálogo com `redirect` privado vai para `/`; com público, volta ao `redirect`. |
| S7-c | Falha transitória no boot (rede/5xx) mantém a sessão guardada; só 401 ou token vencido localmente a encerra. |
| S7-d | `mergeGuestCart` mora em `features/auth/api.ts` (evita o ciclo cart ↔ auth) e uma falha grava `kurio:mergePending`, refeito no próximo boot. |
| S7-e | Exceção de lint explícita para testes de integração com MSW (`@/mocks/test/**` e `@/mocks/seed/constants`). |
| S7-f | `/checkout` é um stub inerte (sem pagamento nem sucesso falso); o Passo 12 o substitui. |
| S7-g | D2 (favorito pendente): o Passo 7 só limpa `kurio:intent`; a intenção é gravada e aplicada no Passo 9. |
| S7-h | `/login` e `/register` são filhas do layout sem caminho `_auth` (foco contínuo ao alternar), não dois arquivos independentes. |
| S7-i | Os guards revalidam a sessão no servidor a cada navegação para rota privada (uma requisição), para perceber expiração sem esperar o próximo request. |

| S8-a | `routes/index.tsx` não tem loader bloqueante: só `prefetchCatalog` (`queryClient.query(...)` sem `await` e sem lançar). Um loader aguardado mostraria o `RoutePending` a cada filtro e anularia o `keepPreviousData`. |
| S8-b | `validateSearch` é uma função tipada (`parseCatalogSearch`), com `.catch` por campo, chaves desconhecidas descartadas (inclui `?scenario=`) e saída canônica de `normalizeCatalogQuery`. O roteador mescla a busca crua com a validada (`{ ...crua, ...validada }`), então uma chave omitida volta com o valor cru: quem lê a busca (loader e componente) normaliza de novo; `parseCatalogSearch` é idempotente. A URL crua só vira canônica na próxima navegação. |
| S8-c | Serializador padrão do roteador (JSON). `q`, `priceMin` e `priceMax` aceitam número (`?q=123` digitado à mão vira número no parse). |
| S8-d | `collections` e `chains` aceitam string, CSV ou lista; itens inválidos caem um a um; uma string só vira `[slug]` (M7/L10; o rodapé não mudou). O tipo de entrada (`CatalogSearchInput`) aceita string para o `Link`. |
| S8-e | `priceMin > priceMax` na URL: os valores são trocados. |
| S8-f | `pageSize` fixo em 12, fora da URL. Página além da última: `replace` para a última, sem nova entrada de histórico. |
| S8-g | Filtro, aba e ordenação empurram entrada no histórico; a busca digitada (debounce de 300 ms; Enter confirma na hora) a substitui. Toda mudança que não é a própria página zera `page` (`applyPatch`). Mudança externa de URL cancela o debounce e ressincroniza o rascunho (`useSearchDraft`). |
| S8-h | `HomePage({ withTitle, search, onSearchChange })` não conhece o roteador; a rota entrega a busca e o `navigate`. Sem `onSearchChange` (plano de fundo do login) a página fica inerte. Abas e paginação são `Link` reais com a busca absoluta (`activeOptions.exact`; o item ativo leva a própria busca para o roteador marcá-lo com `aria-current="page"`). |
| S8-i | Abas = `<nav aria-label="Seções do catálogo">` de links (trocam a URL, não painéis), não `tablist`. |
| S8-j | `id="busca"` no campo (recebe foco com o hash `#busca`); `id="catalogo"` no contêiner da grade, que existe também em carregamento, vazio e erro (âncora estável). |
| S8-k | A barra lateral é `hidden lg:flex`; abaixo de lg o botão "Filtros" abre um `Sheet` à esquerda com o mesmo `FiltersPanel` (montado só aberto: sem controles duplicados; fecha ao chegar em lg). Coleção e rede aplicam na hora; a faixa de preço só em "Aplicar". |
| S8-l | O banner é texto editorial estático (`home-content.ts`); o `<h1>` sr-only "Marketplace de NFTs" continua (e2e e título dependem dele). `hero-ape.png` (1,9 MB) foi removido: o banner usa os WebP de `public/images/nfts`. |
| S8-m | Destaques: `featured` na barra lateral; `items[0..1]` nos banners promocionais. "Explorar" leva a `/#catalogo`; "Ler mais" do blog é `ComingSoon`. |
| S8-n | Cartão leva a `/nft/$nftId` (o Passo 9 trocou `nftPath`/`PendingPath` pelo `Link` tipado). |
| S8-o | Faixa de preço: passos inteiros de 0,01 ETH calculados em `bigint` (`price-range.ts`); URL e API carregam a `DecimalString`; limite igual ao da faixa inteira sai da URL. Rótulo no formatador de §12 (FG24). |
| S8-p | Arte (S5-Q1, desvio de "16 arquivos"): o Figma só tem 4 obras; `IMAGE_POOL_SIZE = 4`, `SEED_VERSION` 2 (bancos persistidos refazem a seed), resumo da seed refixado; imagens com `width`/`height` reais (640) e só o banner e a 1ª fileira carregam já (`loading="eager"`). |
| S8-q | `signal` do Query segue ao Axios (`fetchNfts(query, signal)`); a key leva a consulta normalizada, então uma resposta atrasada de outra consulta nunca cai na key atual. `keepPreviousData` só mostra o último sucesso de outra key; em erro, o painel de erro substitui a grade. Listas saem como parâmetro repetido (`paramsSerializer: { indexes: null }`). |
| S8-r | Retry padrão (2) e, esgotado, "Tentar novamente" chama `refetch()` (`flaky-then-ok` exige os dois). Falha das facets: aviso e botão dentro do painel de filtros; falha dos destaques: o banner some e os promos ficam só com texto. |
| S8-s | Indicador de segundo plano: `isFetching && !isPending` (`role="status"`, "Atualizando resultados…"), grade com `aria-busy` e opacidade reduzida; contagem de resultados anunciada num live region `polite` sempre montado. |
| S8-t | Cobertura: `src/features/catalog/**/*.ts` entra no `vite.config.ts` (componentes `.tsx` são cobertos por testes de componente e de rota, não contados). O kit de teste do MSW passa a expor `server` (`server.use` para respostas controladas). |

| S9-a | `/nft/$nftId`: loader só aquece o cache; 404 renderiza o `NotFound`; erro com "Tentar novamente". |
| S9-c | Um layout por tamanho (`useMediaQuery` 768 px), sem controles duplicados no DOM; mobile sem cabeçalho, rodapé e tab bar (S9-d). |
| S9-e | Edição padrão = a mais barata comprável; o preço segue a edição; teto de quantidade = `min(estoque, máx. por pedido, 99)` derivado a cada render, com o motivo visível no limite. |
| S9-g | Galeria: miniaturas em grupo de rádio; a seleção segue o foco (o Radix falha em toque rápido de seta). |
| S9-i | Favoritar: otimista com snapshot, rollback e toast de erro com "Tentar novamente"; um pedido por vez; `aria-pressed`. |
| S9-j | D2 aplicado: `kurio:intent` lida e apagada uma vez; só vale com usuário, mesmo NFT e endereço igual ao `redirect` guardado. |
| S9-k | S7-o cumprido: mutations de favorito e carrinho comparam usuário/dono atual antes de gravar no cache ou avisar. |

| S10-a | Aviso de mudança de preço/disponibilidade do NFT visto: Toaster (`aria-live="polite"`), uma vez por `(nft, version)`; a reconciliação após reconexão não anuncia. |
| S10-b | Pedido terminal: "Seu pedido foi confirmado." / "Seu pedido foi recusado: <motivo>." uma única vez por pedido e status. |

| S11-a | O badge do carrinho (cabeçalho e tab bar) vem de `Cart.itemCount` do dono atual; sem carrinho carregado não há badge. |
| S11-b | A página do carrinho cota sem carteira nem rede; os totais e o total por linha vêm da cotação e nunca são calculados no cliente (só `format`). Cotação velha fica esmaecida e `aria-busy`. |
| S11-c | O aviso de mudança de preço/estoque compara leituras consecutivas do carrinho (disparadas por `nft.updated` via redutor) e invalida as cotações, porque preço e estoque não mudam `cartVersion`. |
| S11-d | "Conectar e finalizar" só é link com linhas e sem pendência `blocking` (`canProceed`); `WALLET_REQUIRED` não bloqueia. |
| S12-a | Uma tentativa por (usuário, cotação) com chave e corpo congelados ao enviar; reenvios (timeout, rede, 503, reconexão de carteira, retorno do login, refresh) usam a mesma chave e o mesmo corpo. |
| S12-b | Mudança de `hash` da cotação para a mesma rede e carteira exige "Aceitar novos valores"; mudança só de `id` é silenciosa. `QUOTE_STALE` solta a tentativa (nova cotação, nova chave) e nunca cria pedido. |
| S12-c | Refresh com tentativa `submitted`: retoma sozinho (reenvio ou `GET /orders/:id`). Com só linhas travadas e pedido pendente, `/checkout` leva ao pedido. |
| S12-d | Campos de carteira cadastrada são somente leitura (D4); "Usar outra carteira?" começa com os campos vazios (`oneOff`, D5). O botão de confirmar valida ao clicar (não fica desabilitado por formulário incompleto). |
| S12-e | Pedido pendente: polling de 3 s só com o tempo real fora do ar (`useRealtimeStatus`); com o socket no ar vale `order.updated`. |
| S13-a | Recibo só para `confirmed`, do snapshot do pedido; sem rota de explorador o hash é texto (FG37). Diálogo no desktop, página no mobile. |
| S13-b | 403 não vaza dados do pedido; `declined` mantém o carrinho e oferece voltar ao carrinho ou tentar de novo. |
| S14-a | `/account` é o layout privado das telas da conta (barra lateral + `Outlet`); `/account` leva ao perfil. |
| S14-b | Perfil: um "Salvar" valida dados e senha com os schemas do contrato e envia só o que mudou; erros do servidor vão ao campo; a sessão (`qk.session()`) é invalidada para o cabeçalho acompanhar. |
| S14-d | Carteiras: principal e secundária são formulários independentes; salvar cria (POST) se o papel está livre e atualiza (PATCH) se existe, então nunca há duas principais (o servidor ainda responde `WALLET_ROLE_TAKEN`). Secundária só depois da principal. |
| S14-j | `PendingPath` e `linkTo()` removidos: todas as rotas existem e `NavTarget` é `LinkProps['to']`. |

## 18. Limitações conhecidas

- Token em `localStorage` (mock); sem cookie httpOnly nem CSRF real.
- Mock multi-aba não sincroniza ao vivo (§13). A sessão também não é sincronizada entre abas: um login ou logout em uma aba só chega às outras no próximo request (401) ou no recarregamento; não há evento `storage` (limitação conhecida, mantida).
- Sem rate limiting real; não simulado.
- A preencher no Step 18.
