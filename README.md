# Kurio — Marketplace de NFTs

SPA em React + TypeScript que implementa o desafio de frontend "NFT Marketplace": descoberta, compra e conta do colecionador, em desktop e mobile. Toda a "API" (REST e Socket.IO) é simulada na camada de rede com MSW; não há backend nem serviço privado.

- **Aplicação publicada:** https://junglegaming-fawn.vercel.app (build de demonstração, mocks ligados)
- **Repositório:** https://github.com/brunooborges/junglegaming-nft-marketplace
- **Arquitetura, contratos, cache, sessão, limitações, desvios do Figma e decisões de UX:** [`ARCHITECTURE.md`](ARCHITECTURE.md)
- **Contratos REST, eventos e controle do mock:** [`docs/contracts.md`](docs/contracts.md)

## Sumário

1. [Stack](#1-stack)
2. [Requisitos e setup](#2-requisitos-e-setup)
3. [Comandos](#3-comandos)
4. [Variáveis de ambiente](#4-variáveis-de-ambiente)
5. [Credenciais e dados fictícios](#5-credenciais-e-dados-fictícios)
6. [Cenários do mock: seleção e reset](#6-cenários-do-mock-seleção-e-reset)
7. [Como reproduzir cada fluxo de falha](#7-como-reproduzir-cada-fluxo-de-falha)
8. [Tempo real (Socket.IO)](#8-tempo-real-socketio)
9. [Estrutura do projeto](#9-estrutura-do-projeto)
10. [Estratégia de testes](#10-estratégia-de-testes)
11. [Lighthouse](#11-lighthouse)
12. [Deploy](#12-deploy)
13. [Limitações conhecidas e desvios do Figma](#13-limitações-conhecidas-e-desvios-do-figma)

## 1. Stack

| Responsabilidade | Tecnologia                                                                    |
| ---------------- | ----------------------------------------------------------------------------- |
| Interface        | React 19, TypeScript `strict`, Vite                                           |
| Roteamento       | TanStack Router (file-based, search params validados com Zod, guards)         |
| Estado remoto    | TanStack Query v5                                                             |
| HTTP             | Axios (instância única, interceptors, erros normalizados em `ApiError`)       |
| Contratos        | Zod em `src/contracts/`, compartilhados pelo cliente e pelos mocks            |
| Tempo real       | `socket.io-client`                                                            |
| Mocks            | MSW v2 (`http` + `ws`) e `@mswjs/socket.io-binding`                           |
| Estilo           | Tailwind CSS v4, shadcn/ui (Radix) retematizado com os tokens do Figma        |
| Testes           | Vitest + Testing Library + MSW (unidade/integração); Playwright (E2E, visual) |
| Auditoria        | Lighthouse CI (`@lhci/cli`), ver [seção 11](#11-lighthouse)                   |

Detalhes e justificativas: [ARCHITECTURE.md §2](ARCHITECTURE.md#2-stack-e-motivos).

## 2. Requisitos e setup

- **Node.js** `^22.12.0` ou `^24.0.0` (campo `engines` do `package.json`)
- **pnpm** `12.21.0` (campo `packageManager`; com Corepack: `corepack enable`)
- Chromium do Playwright, só para os testes E2E

```bash
git clone https://github.com/brunooborges/junglegaming-nft-marketplace.git kurio && cd kurio
pnpm install --frozen-lockfile        # usa o pnpm-lock.yaml versionado
pnpm exec playwright install chromium # apenas para pnpm test:e2e / visual:compare
pnpm dev:mocks                        # http://localhost:5173 com MSW ligado
```

Nenhuma conta, chave ou serviço externo é necessário: o checkout limpo roda sozinho.

## 3. Comandos

Todos existem em `package.json`.

| Comando                | O que faz                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`             | Vite em desenvolvimento **sem** mocks (`VITE_ENABLE_MOCKS=false`): espera uma API real em `VITE_API_BASE_URL`                        |
| `pnpm dev:mocks`       | Vite em desenvolvimento com MSW e Socket.IO simulados (`--mode mocks`). **Use este para avaliar**                                    |
| `pnpm build`           | `tsc -b` + build de produção sem mocks (o `mockServiceWorker.js` é removido do `dist`)                                               |
| `pnpm build:demo`      | `tsc -b` + build de produção com mocks ligados (`--mode mocks`). É o build publicado                                                 |
| `pnpm preview`         | Serve o `dist` já gerado (`vite preview`). Rode `pnpm build:demo` antes para ter mocks                                               |
| `pnpm typecheck`       | `tsc -b`                                                                                                                             |
| `pnpm lint`            | ESLint (inclui `jsx-a11y` e as fronteiras de import de `eslint.boundaries.js`)                                                       |
| `pnpm format`          | Prettier em todo o repositório                                                                                                       |
| `pnpm test`            | Vitest (unidade e integração com MSW) uma vez                                                                                        |
| `pnpm test:coverage`   | Vitest com cobertura V8 (limites de 80 % em `vite.config.ts`)                                                                        |
| `pnpm test:e2e`        | Playwright: constrói o build de demo, sobe `vite preview` na porta 4174 e roda os 3 projetos. Relatório HTML em `playwright-report/` |
| `pnpm test:visual`     | Só a regressão visual (`e2e/visual-regression.spec.ts`, desktop e mobile), contra as baselines versionadas                           |
| `pnpm test:e2e:update` | Igual ao `test:e2e` com `--update-snapshots`: regrava as baselines visuais (use `-- visual-regression` para só elas)                 |
| `pnpm visual:compare`  | Captura as telas e mede a diferença contra os quadros do Figma, exportados à parte (ver [seção 10](#10-estratégia-de-testes))        |
| `pnpm lhci`            | Auditoria Lighthouse oficial (build local em HTTP/2), ver [seção 11](#11-lighthouse)                                                 |
| `pnpm lhci:prod`       | Mesma auditoria contra a URL pública na Vercel, ver [seção 11](#11-lighthouse)                                                       |

Para abrir o relatório e os traces do Playwright depois de uma execução: `pnpm exec playwright show-report`. Os traces de falhas são guardados (`trace: 'retain-on-failure'`) em `test-results/<teste>/trace.zip` e também aparecem no relatório; para um trace isolado: `pnpm exec playwright show-trace test-results/<teste>/trace.zip`. `playwright-report/` e `test-results/` são gerados a cada execução e não são versionados.

Verificação completa antes de entregar: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e`.

## 4. Variáveis de ambiente

Todas são `VITE_*` (públicas, vão para o bundle) e não há segredos. Modelo em [`.env.example`](.env.example); o modo `mocks` usa o [`.env.mocks`](.env.mocks) versionado.

| Variável            | Padrão  | Descrição                                                                                                                                                 |
| ------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL` | `/api`  | URL base da API REST. Relativa quando atendida pelo MSW ou por um proxy do mesmo domínio                                                                  |
| `VITE_ENABLE_MOCKS` | `false` | `true` liga o MSW (Service Worker + Socket.IO simulado) antes do primeiro render. `pnpm dev:mocks` e `pnpm build:demo` já definem `true` via `.env.mocks` |
| `VITE_SOCKET_URL`   | vazio   | URL do servidor Socket.IO. Vazio = mesma origem da página. Uma origem de terceiros conecta como visitante (o token só vai para a origem da página/API)    |

Para usar `.env` próprio: `cp .env.example .env` (arquivos `.env*` são ignorados pelo git, exceto `.env.example` e `.env.mocks`).

## 5. Credenciais e dados fictícios

Fonte única: `PUBLIC_FIXTURES` em [`src/mocks/seed/constants.ts`](src/mocks/seed/constants.ts). O mock guarda apenas hash PBKDF2-SHA-256 com salt; a senha em claro só existe nesse objeto de fixtures.

| Usuário                        | E-mail               | Senha           | Carteiras                                                          | Dados semeados                                                                            |
| ------------------------------ | -------------------- | --------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| **A** — Ana Ribeiro (`usr_a`)  | `ana@kurio.test`     | `Ana@Kurio2026` | principal Ethereum (MetaMask) e secundária Polygon (WalletConnect) | favoritos `nft_001`, `nft_003`, `nft_010`; pedido confirmado `ord_a_0001`; carrinho vazio |
| **B** — Beatriz Lima (`usr_b`) | `beatriz@kurio.test` | `Bia@Kurio2026` | principal Solana (Coinbase Wallet)                                 | favorito `nft_004`; carrinho com `nft_006-1of10` × 1                                      |

Cadastrar um e-mail de A ou B produz o erro de conflito de cadastro.

| Cupom       | Efeito                                                    |
| ----------- | --------------------------------------------------------- |
| `KURIO10`   | 10 %, sem mínimo, válido até 2099                         |
| `MINT15`    | 15 %, exige subtotal mínimo de 1.0 ETH                    |
| `EXPIRED20` | expirado em 2025-01-01 (resposta de cupom expirado)       |
| `NAOEXISTE` | qualquer código desconhecido (resposta de cupom inválido) |

Outros dados: códigos de indicação `KURIO-2026`, `GREENMINT`, `AMIGO-MINT`; taxas de rede Ethereum 0.0042, Polygon 0.0003, Solana 0.0001 ETH; 64 NFTs (`nft_001` a `nft_064`), 9 coleções, 3 redes, preços de 0.02 a 12.30 ETH.

NFTs com propriedades garantidas pela seed:

| NFT       | Propriedade                                                              |
| --------- | ------------------------------------------------------------------------ |
| `nft_001` | Em destaque; 4 edições disponíveis (Ethereum)                            |
| `nft_002` | Edição 1/1 esgotada, demais disponíveis (edição indisponível)            |
| `nft_003` | Polygon; junto com `nft_001` no carrinho gera aviso de rede incompatível |
| `nft_004` | Solana                                                                   |
| `nft_005` | Todas as edições esgotadas                                               |
| `nft_006` | Edição 1/10 com só 2 unidades (limite de quantidade)                     |
| `nft_007` | 1/50 a 0.1 e ABERTA a 0.2 ETH (precisão: 0.1 + 0.2 = 0.3)                |
| `nft_008` | Edição única indisponível (não ofertada)                                 |
| `nft_999` | Não existe (404)                                                         |

## 6. Cenários do mock: seleção e reset

Os cenários vivem no **servidor mock** (MSW), nunca na UI: componentes, hooks e o cliente Axios não têm respostas fictícias. O estado do mock (DB e cenários ativos) fica em `localStorage` (`kurio-mock:db:v1`, `kurio-mock:scenarios`), então sobrevive a refresh.

> No build de demonstração (`pnpm dev:mocks`, `pnpm build:demo`) há um **painel flutuante "Cenários do mock"** (botão no canto inferior esquerdo no desktop e na borda direita no mobile): lista os cenários de `GET /__mock/state`, liga/desliga cada um (`PUT /__mock/scenarios`) e tem "Restaurar dados" e "Restaurar tudo (padrão)" (`POST /__mock/reset`, recarrega a página). Opera pelo teclado (Tab, Espaço, Esc recolhe). Ele não existe no `pnpm build` de produção. A seleção também pode ser feita por URL, pelo console (`window.__mock`) ou pelos endpoints HTTP abaixo.

### 6.1 Selecionar

1. **Pela URL**, na carga da página: `?scenario=<id>` ou vários separados por vírgula, por exemplo `/?scenario=slow` ou `/?scenario=slow,payment-declined`. O parâmetro é lido no boot do mock, persistido e **removido da URL** (`history.replaceState`), então recarregar não rearma cenários de disparo único. Ids desconhecidos são ignorados com aviso no console. Cenários compõem; em conflito de latência vale o último.
2. **Pelo console do navegador** (`window.__mock`, disponível com `ready === true`), ver 6.2.
3. **Pelos endpoints HTTP** `/api/__mock/*`, ver 6.3.

`?scenario=default` volta ao comportamento normal (latência de 200 ms, pedidos confirmam em 3 s, socket estável), mas **não** restaura os dados.

### 6.2 `window.__mock`

Disponível só quando o mock está ligado. No console da página:

```js
await __mock.state() // { scenarios, seedVersion, now, available }
await __mock.reset() // restaura a seed e rearma os cenários ativos (disparo único volta a valer)
await __mock.reset(['default']) // restaura a seed E volta ao cenário padrão
await __mock.setScenarios(['slow', 'payment-declined']) // troca os cenários ativos, sem mexer nos dados
await __mock.patchNft('nft_001', { editions: [{ id: 'nft_001-open', price: '0.5' }] })
await __mock.settleOrder('ord_…', { status: 'confirmed' }) // ou { status: 'declined', declineReason: '…' }
await __mock.expireSessions() // todas as sessões; ou expireSessions('usr_a')
await __mock.disconnectConnection('<connectionId>') // derruba a conexão de carteira simulada
await __mock.duplicateLast('nft.updated') // reemite o último envelope com o MESMO eventId
await __mock.staleNft('nft_001') // emite nft.updated com version − 1
await __mock.disconnectSockets({ blockReconnectMs: 3000 }) // derruba os sockets e recusa reconexão por 3 s
await __mock.emitEvent(envelope) // entrega um envelope válido (Zod); só existe aqui, não tem endpoint HTTP
```

### 6.3 Endpoints HTTP `MOCK-*`

Prefixo `/api/__mock`. Como o Service Worker só intercepta requisições **da página**, chame-os com `fetch` no console da aba (não com `curl`):

```js
await fetch('/api/__mock/reset', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ scenarios: ['default'] }),
})
```

| #       | Endpoint                                         | Corpo                                                   | Efeito                                                             |
| ------- | ------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------ |
| MOCK-1  | `POST /__mock/reset`                             | `{ scenarios?: ScenarioId[] }`                          | Restaura a seed, limpa sessões, chaves de idempotência e conexões  |
| MOCK-2  | `GET /__mock/state`                              | —                                                       | Cenários ativos, versão da seed, "agora" do mock e ids disponíveis |
| MOCK-3  | `PUT /__mock/scenarios`                          | `{ scenarios: ScenarioId[] }`                           | Ativa cenários (rearma os de disparo único)                        |
| MOCK-4  | `PATCH /__mock/nfts/:nftId`                      | `{ editions: { id; price?; available?; status? }[] }`   | Muta o NFT, incrementa a versão e emite `nft.updated`              |
| MOCK-5  | `POST /__mock/orders/:orderId/settle`            | `{ status: 'confirmed' \| 'declined'; declineReason? }` | Liquida um pedido pendente agora                                   |
| MOCK-6  | `POST /__mock/wallet-connections/:id/disconnect` | —                                                       | Derruba a conexão de carteira e emite `wallet.disconnected`        |
| MOCK-7  | `POST /__mock/socket/duplicate-last`             | `{ type?: string }`                                     | Reemite o último envelope (mesmo `eventId`)                        |
| MOCK-8  | `POST /__mock/socket/stale`                      | `{ nftId }`                                             | Emite `nft.updated` antigo (`version − 1`)                         |
| MOCK-9  | `POST /__mock/socket/disconnect`                 | `{ blockReconnectMs?: number }`                         | Fecha os sockets e recusa reconexão pelo período                   |
| MOCK-10 | `POST /__mock/sessions/expire`                   | `{ userId?: string }`                                   | Expira as sessões (todas ou de um usuário)                         |

Corpos, códigos de resposta e notas de cada endpoint: [`docs/contracts.md` §7](docs/contracts.md).

### 6.4 Reset

| Quero…                                         | Faça                                                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Voltar a seed e o cenário padrão               | `await __mock.reset(['default'])` e recarregue a página                                     |
| Rearmar um cenário de disparo único            | `await __mock.reset()` (mantém os cenários ativos) ou ative-o de novo                       |
| Limpar tudo, inclusive sessão e carrinho local | DevTools > Application > Clear site data, ou `localStorage.clear(); sessionStorage.clear()` |

A seed é determinística (PRNG fixo, `SEED_EPOCH` constante): o reset restaura o mesmo estado byte a byte.

## 7. Como reproduzir cada fluxo de falha

Sempre com `pnpm dev:mocks` ou a URL publicada. Receitas reutilizadas abaixo:

- **Receita C (compra):** entre como Ana (`/login?redirect=/checkout`, `ana@kurio.test` / `Ana@Kurio2026`) com um item no carrinho. Para ter o item: abra `/nft/nft_001`, escolha a edição **ABERTA**, quantidade 2 e clique em **Comprar** (adiciona ao carrinho e abre `/cart`); depois **Conectar e finalizar**. No `/checkout`, os campos de carteira vêm da carteira cadastrada; clique em **Confirmar compra**. Total esperado: `0.1642 ETH`.
- **Cenário antes do login:** o `?scenario=` vale para a carga da página; abra a URL com o parâmetro, depois navegue pela própria aplicação (a navegação interna não recarrega e preserva o cenário).

| Cenário (`?scenario=`)       | O que faz                                                                                                           | Como reproduzir pela UI                                                                                                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `default`                    | Latência fixa de 200 ms; pedido confirma 3 s após criado; socket estável                                            | Fluxo feliz: catálogo, detalhe, carrinho, Receita C. O recibo abre quando o pedido vira `confirmed` (~3 s)                                                                                                         |
| `catalog-empty`              | `GET /nfts` vazio; destaques sem item                                                                               | Abra `/?scenario=catalog-empty`: o catálogo mostra o estado vazio e o banner de destaque some. Filtros continuam listados (contagens globais)                                                                      |
| `slow`                       | +2500 ms em todo GET e em `POST /quotes`                                                                            | Abra `/?scenario=slow`: skeletons com shimmer no catálogo, depois no detalhe (`/nft/nft_001`) e no resumo do carrinho. Com `prefers-reduced-motion` o shimmer não anima                                            |
| `latency-variable`           | Latência pseudoaleatória de 100 a 1500 ms (PRNG fixo; a sequência reinicia no reset)                                | Abra `/?scenario=latency-variable` e troque filtros, ordenação e páginas em sequência: cada resposta chega em um tempo diferente, reproduzível após `__mock.reset()`                                               |
| `out-of-order`               | `GET /nfts`: requisições ímpares levam 1500 ms, pares 150 ms                                                        | Abra `/?scenario=out-of-order` e, antes de 1,5 s, mude um filtro. A primeira resposta (lenta) chega depois da segunda e é descartada: a grade mostra o resultado da consulta atual e a URL coincide com ela        |
| `offline`                    | Todo REST (exceto `/__mock`) falha como erro de rede; socket derrubado e reconexão recusada                         | Abra `/?scenario=offline`: erro de rede com **Tentar novamente**. Recuperar: `await __mock.setScenarios(['default'])` no console e clicar em **Tentar novamente**                                                  |
| `timeout`                    | `GET /nfts` e `GET /nfts/:id` respondem após 15 s (timeout do Axios: 10 s)                                          | Abra `/?scenario=timeout` ou `/nft/nft_001` direto: após o timeout (e até 2 repetições automáticas, cerca de 30 s no total) aparece o erro de tempo esgotado com **Tentar novamente**                              |
| `http-500`                   | `GET /nfts` → 500 `INTERNAL_ERROR`                                                                                  | Abra `/?scenario=http-500`: painel de erro no lugar da grade, com **Tentar novamente**                                                                                                                             |
| `http-503`                   | `GET /nfts` e `GET /nfts/:id` → 503 com `retryAfterMs: 1000`                                                        | Abra `/?scenario=http-503` (catálogo) ou `/nft/nft_001` (detalhe): o cliente repete até 2 vezes respeitando o `Retry-After`, depois mostra o erro                                                                  |
| `flaky-then-ok`              | As 3 primeiras `GET /nfts` após ativar → 503; depois sucesso                                                        | Abra `/?scenario=flaky-then-ok`: os 2 retries automáticos também falham e o erro aparece; clique em **Tentar novamente** e a grade carrega                                                                         |
| `session-expired`            | Ao ativar, expira todas as sessões; a próxima chamada autenticada → 401 `SESSION_EXPIRED`                           | Entre como Ana, depois no console `await __mock.setScenarios(['session-expired'])` e navegue para `/account/profile` ou `/checkout`: vai para `/login?redirect=…&reason=expired`; em rota pública só um aviso      |
| `session-expire-on-checkout` | Disparo único: a 1ª `POST /orders` autenticada expira a sessão e responde 401 (nada é criado)                       | Abra `/?scenario=session-expire-on-checkout`, siga a Receita C até **Confirmar compra**: redireciona ao login com `reason=expired`. Entre de novo como Ana: volta ao `/checkout` com rascunho e carrinho; confirme |
| `form-server-validation`     | `PATCH /me/profile`, `POST`/`PATCH /me/wallets` e `POST /me/password` → 400 com `fieldErrors` fixos                 | Ative o cenário, entre como Ana e salve o perfil, uma carteira ou a troca de senha, mesmo com dados válidos: os erros do servidor aparecem nos campos (`aria-invalid` e mensagem associada)                        |
| `favorite-fail`              | `PUT`/`DELETE /me/favorites/*` → 503                                                                                | Entre como Ana, abra `/nft/nft_001` e favorite: o coração muda de forma otimista, volta (rollback) e aparece um aviso de erro com **Tentar novamente**                                                             |
| `price-changed`              | Disparo único: na 1ª `POST /orders`, o preço da edição da 1ª linha sobe 10 % e responde 409 `QUOTE_STALE`           | Receita C com `?scenario=price-changed`: a tela mostra "Os valores da compra mudaram" com as diferenças, e **Confirmar compra** fica desabilitado até **Aceitar novos valores**. Nenhum pedido é criado antes      |
| `edition-sold-out`           | Disparo único: na 1ª `POST /orders`, a edição da 1ª linha zera o estoque e responde 409 `QUOTE_STALE`               | Receita C com `?scenario=edition-sold-out`: aparece o aviso de item esgotado, a compra fica bloqueada e o carrinho mantém a linha com a pendência (nunca some em silêncio)                                         |
| `timeout-after-create`       | A 1ª requisição por chave cria o pedido e responde após 15 s; replays respondem em 200 ms                           | Receita C com `?scenario=timeout-after-create`: a UI estoura o timeout, reenvia com a **mesma chave** e chega a `/orders/<id>` com um único pedido (em até ~30 s)                                                  |
| `payment-declined`           | Pedidos novos são recusados (`insufficient_funds`) 3 s após criados                                                 | Receita C com `?scenario=payment-declined`: `/orders/<id>` mostra "Aguardando confirmação" e depois o motivo da recusa, com **Voltar ao carrinho** e **Tentar novamente**. O carrinho segue intacto                |
| `payment-pending-long`       | Pedidos novos ficam `pending` até serem liquidados pelo controle                                                    | Receita C com `?scenario=payment-pending-long`: o pedido fica pendente (também após refresh). Liquide com `await __mock.settleOrder('<orderId da URL>', { status: 'confirmed' })` ou `'declined'`                  |
| `wallet-rejected`            | `POST /wallet-connections` → 409 `WALLET_REJECTED`                                                                  | Receita C com `?scenario=wallet-rejected`: ao confirmar, a conexão é recusada, aparece a mensagem de carteira recusada e é possível tentar de novo; nenhum pedido é criado                                         |
| `wallet-disconnect`          | A conexão da carteira cai 2 s após criada (emite `wallet.disconnected`); `POST /orders` → 409 `WALLET_DISCONNECTED` | Receita C com `?scenario=wallet-disconnect`: o cliente reconecta a carteira uma vez e reenvia com a mesma chave; o pedido sai uma vez só                                                                           |

Fluxos de falha que **não** precisam de cenário:

| Fluxo                                   | Como                                                                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFT inexistente                         | Abra `/nft/nft_999`: página 404. Rota desconhecida (`/qualquer`) também mostra 404                                                                                      |
| Edição indisponível / limite de estoque | `/nft/nft_002` (1/1 esgotada) e `/nft/nft_006` (1/10 com 2 unidades: o stepper para em 2 e mostra o motivo)                                                             |
| Conflito de cadastro                    | `/register` com `ana@kurio.test`: erro de e-mail já cadastrado no campo                                                                                                 |
| Credenciais inválidas                   | `/login` com senha errada: erro no formulário, sem expirar sessão                                                                                                       |
| Cupom inválido ou expirado              | No `/cart`: `NAOEXISTE` (inválido), `EXPIRED20` (expirado), `MINT15` com subtotal abaixo de 1.0 ETH                                                                     |
| Acesso não autorizado                   | Sem login, `/checkout` e `/account/*` redirecionam para `/login?redirect=…`. Como Beatriz, abrir `/orders/ord_a_0001` mostra "sem permissão" (403), sem dados do pedido |
| Preço mudando com o carrinho aberto     | Veja a [seção 8](#8-tempo-real-socketio)                                                                                                                                |

## 8. Tempo real (Socket.IO)

O app usa o `socket.io-client` real, em `transports: ['websocket']`, contra um servidor Socket.IO simulado no navegador (MSW `ws` + `@mswjs/socket.io-binding`). Todo evento nasce no servidor mock, a partir de uma mudança no DB; a UI nunca recebe eventos por setters nem pelo cache. `<html data-realtime="connected|connecting|disconnected">` espelha o estado da conexão.

Eventos: `nft.updated` (preço e disponibilidade no catálogo, detalhe e carrinho) e `order.updated` (pedido pendente, confirmado ou recusado); há também `wallet.disconnected`. Envelope: `{ eventId, type, resource: {kind,id}, version, userId?, payload }`. Duplicatas (mesmo `eventId`) e eventos antigos (`version` menor que a conhecida) são descartados; ao reconectar, os recursos ativos são reconciliados com o REST. Detalhes: [ARCHITECTURE.md §11](ARCHITECTURE.md#11-reconciliação-em-tempo-real).

Controles (console da aba, ou os `MOCK-*` da seção 6.3):

| Quero…                                        | Faça                                                                                                                               | Resultado esperado                                                                                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Mudar preço ou estoque (emitir `nft.updated`) | `await __mock.patchNft('nft_001', { editions: [{ id: 'nft_001-open', price: '0.5' }] })`                                           | Catálogo, detalhe e carrinho atualizam; carrinho avisa a mudança e a cotação é recalculada                                  |
| Mudar preço com o carrinho/checkout aberto    | Receita C até `/checkout`, depois o `patchNft` acima em outra posição do console                                                   | O resumo muda e o checkout exige **Aceitar novos valores** antes de confirmar (cotação desatualizada bloqueada)             |
| Evento duplicado                              | Faça um `patchNft` e depois `await __mock.duplicateLast('nft.updated')`                                                            | Nada muda de novo: sem segundo aviso nem reaplicação do efeito                                                              |
| Evento antigo (stale)                         | Faça um `patchNft` no NFT e depois `await __mock.staleNft('nft_001')`                                                              | O estado mais novo permanece; a versão antiga é ignorada. Exige NFT já na versão 2 ou superior (faça o `patchNft` antes)    |
| Queda de conexão                              | `await __mock.disconnectSockets({ blockReconnectMs: 3000 })`                                                                       | `data-realtime` vai a `disconnected`, volta a `connected` e a UI reconcilia com o REST                                      |
| Pedido pendente com queda                     | Receita C com `payment-pending-long`; com o pedido pendente, `disconnectSockets({ blockReconnectMs: 5000 })`; depois `settleOrder` | Enquanto o socket está fora, a tela consulta o pedido a cada 3 s; ao reconectar mostra o estado final, sem pedido duplicado |
| Liquidar pedido                               | `await __mock.settleOrder('<id>', { status: 'confirmed' })`                                                                        | Emite `order.updated`; pedidos terminais nunca regridem                                                                     |

Limitações do transporte simulado (resumo; completo em [ARCHITECTURE.md §13](ARCHITECTURE.md#13-mocks-msw-socketio-transporte-e-limitações)): só `websocket` (sem long-polling), salas emuladas, sem recuperação de estado do Socket.IO (eventos emitidos com o cliente fora do ar se perdem e a reconciliação é via REST), e cada aba tem o próprio "servidor" mock (eventos de uma aba não chegam à outra).

## 9. Estrutura do projeto

```
src/
  main.tsx          # sobe o MSW (se VITE_ENABLE_MOCKS) e depois renderiza
  app/              # providers, router, error boundary, toaster
  routes/           # file routes finas: validateSearch, guards, loaders
  features/         # catalog, nft, favorites, cart, checkout, orders, auth, profile, wallets
                    #   cada uma: api.ts (Axios + Zod), queries.ts, components/, index.ts
  contracts/        # schemas Zod e tipos inferidos (REST, eventos, controle do mock)
  lib/              # http (Axios, ApiError), money (bigint wei), query-keys, storage, redirect…
  realtime/         # fábrica do socket, reducer, deduplicação, reconciliação
  components/       # ui (shadcn retematizado), layout, feedback, forms
  mocks/            # ÚNICO lugar com dados fictícios: db, seed, handlers, cenários, socket, controle
e2e/                # Playwright: fixtures/, specs e visual/ (comparação com o Figma)
docs/               # contracts.md (contratos REST, eventos e controle do mock)
public/             # mockServiceWorker.js, imagens locais dos NFTs
```

As fronteiras entre camadas são impostas pelo ESLint (`eslint.boundaries.js`): por exemplo, só `src/main.tsx` importa `mocks`, e `contracts` só depende de `zod`. Tabela completa de rotas e regras: [ARCHITECTURE.md §3 e §4](ARCHITECTURE.md#3-rotas).

Rotas: `/`, `/nft/$nftId`, `/cart`, `/checkout` (autenticada), `/orders/$orderId` (autenticada, dona), `/login`, `/register`, `/account/profile` e `/account/wallets` (autenticadas) e `*` (404).

## 10. Estratégia de testes

| Camada             | Ferramenta                                        | O que cobre                                                                                                                                               |
| ------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unidade            | Vitest                                            | `money` (precisão em `bigint`), schemas Zod, normalização de query do catálogo, `redirect`, reducers de eventos, máquina de tentativa do checkout         |
| Integração com MSW | Vitest + Testing Library + `msw/node`             | Componentes e rotas contra os **mesmos handlers** do navegador (`src/mocks/test/`); transporte Socket.IO com o `socket.io-client` real atravessando o MSW |
| E2E                | Playwright (`pnpm test:e2e`)                      | Fluxos e falhas sobre o build de demo, com o servidor mock real; eventos de tempo real passam pelo `socket.io-client`, REST pelos handlers MSW            |
| Comparação visual  | Playwright + `pixelmatch` (`pnpm visual:compare`) | Mede a diferença de cada tela contra os quadros do Figma                                                                                                  |

**E2E.** `playwright.config.ts` define 3 projetos Chromium: `desktop-chromium` (1440 × 900), `tablet` (768 × 1024) e `mobile-chromium` (390 × 844, perfil Pixel 7). Specs de servidor mock (`mocks`, `socket`, `realtime`) rodam só no desktop, pois não dependem de viewport. O servidor é o build de demo em `vite preview` na porta 4174. Cada teste parte de um estado isolado: o fixture `e2e/fixtures/mock.ts` abre a página, espera `window.__mock.ready` e faz o reset do mock, com a opção `scenarios` por teste (`test.use({ scenarios: ['price-changed'] })`). Relógio e latência são controlados com `page.clock` e cenários; relatório HTML e traces de falhas (`retain-on-failure`) ficam em `playwright-report/` e `test-results/`.

Arquivos de `e2e/`: `smoke`, `shell`, `catalog`, `detail`, `auth`, `cart`, `checkout`, `checkout-realtime`, `purchase-journey`, `keyboard`, `loading-failure`, `order`, `account`, `scenario-panel`, `realtime`, `socket`, `mocks` e `visual-regression` (specs), mais `fixtures/` e `visual/`.

**Regressão visual.** `e2e/visual-regression.spec.ts` usa `expect(page).toHaveScreenshot()` em início, detalhe, carrinho e pagamento, nos projetos desktop (1440) e mobile (390), com seed fixa, relógio fixo (`page.clock.install`), `reducedMotion: 'reduce'`, animações desligadas, painel de desenvolvimento escondido e fontes e imagens carregadas antes da captura, sem máscaras. As baselines ficam versionadas em `e2e/visual-regression.spec.ts-snapshots/` (`<tela>-<projeto>-<plataforma>.png`; as atuais são `win32`: em outro sistema operacional gere as próprias com `pnpm test:e2e:update -- visual-regression`, pois a renderização de fonte difere). Uma mudança visual intencional exige regravar e revisar os PNG no diff.

**Comparação com o Figma.** `pnpm visual:compare` (`playwright.visual.config.ts`) constrói o build de demo, captura cada tela em 2× e compara com os PNG exportados do Figma. Esses PNG **não são versionados**: para usar a ferramenta, exporte os quadros do arquivo do Figma em 2× e salve cada um como `<tela>.png` em `design/figma-reference/` (pasta ignorada pelo git) ou em outra pasta apontada por `VISUAL_REFERENCE_DIR`. Os nomes de tela estão em `SCREENS`, em `e2e/visual/visual.spec.ts` (`desktop-inicio`, `mobile-inicio`, `desktop-login`, `mobile-login`, `desktop-cadastro`, `mobile-cadastro`, `desktop-detalhes-do-nft`, `mobile-detalhes-do-nft`, `desktop-carrinho-de-nfts`, `mobile-carrinho-de-nfts`, `desktop-pagamento`, `mobile-pagamento`, `desktop-confirmacao-de-pedido`, `desktop-perfil-do-colecionador` e `desktop-carteiras`). Uma tela sem o PNG correspondente é ignorada, com a mensagem `referência ausente` e o caminho esperado; sem nenhum PNG o comando só executa a verificação de largura máxima (`max-width-1920`). Grava imagem nossa, referência, diff e resumo com o percentual de diferença em `reports/visual-qa/` (ignorado pelo git). Opções: `VISUAL_REFERENCE_DIR`, `VISUAL_BASE_URL` (usa um servidor já no ar, por exemplo `pnpm dev:mocks`), `VISUAL_CROP="x,y,largura,altura"` e `--grep <tela>`. É uma ferramenta de conferência, **não** a regressão visual da suíte (essa é a de cima) (ver [seção 13](#13-limitações-conhecidas-e-desvios-do-figma)).

Cobertura (`pnpm test:coverage`): V8, com limite de 80 % configurado em `vite.config.ts`.

## 11. Lighthouse

```bash
export CHROME_PATH="/caminho/para/chrome"   # só se o Chrome/Chromium não estiver no caminho padrão
pnpm lhci        # auditoria oficial: build local, HTTP/2
pnpm lhci:prod   # referência: a URL pública na Vercel
```

`pnpm lhci` (`scripts/lighthouse.mjs`) constrói o **build de demonstração** em `dist-lighthouse/` (`vite build --mode mocks`, cenário `default`), sobe `vite preview` dessa pasta na porta 4175 com **HTTPS/HTTP/2** (certificado autoassinado gerado na hora pelo `@vitejs/plugin-basic-ssl`, ligado por `PREVIEW_HTTPS=true`) e roda o Lighthouse CI ([`lighthouserc.cjs`](lighthouserc.cjs), `@lhci/cli`) em `/` e `/nft/nft_001`, **mobile e desktop, 3 execuções cada**, com o Chrome em `--headless=new --disable-gpu` (e `--ignore-certificate-errors` só no alvo local). As asserções (Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 90, LCP ≤ 2,5 s, CLS ≤ 0,1, TBT ≤ 200 ms) são **avisos**: não derrubam o comando. Leva alguns minutos e exige Chrome/Chromium instalado.

`pnpm lhci:prod` roda a mesma configuração contra https://junglegaming-fawn.vercel.app (ou `LIGHTHOUSE_BASE_URL`), sem build local.

Resultados em `reports/lighthouse/` (oficial) e `reports/lighthouse/production/` (referência): relatórios HTML e JSON de cada execução em `mobile/` e `desktop/`, mais `summary.md` e `summary.json` com as **medianas** (e o protocolo usado). As medianas, LCP/CLS/TBT, versões, ambiente, condições de execução e o porquê de HTTP/2 e `--disable-gpu` estão em [ARCHITECTURE.md §15](ARCHITECTURE.md#15-resultados-lighthouse).

## 12. Deploy

- **Plataforma:** Vercel, projeto Vite. URL pública: https://junglegaming-fawn.vercel.app
- [`vercel.json`](vercel.json): `pnpm install --frozen-lockfile`, build `pnpm build:demo` (**com mocks**), saída `dist`. Também define os cabeçalhos de segurança (CSP sem `unsafe-eval`, `nosniff`, COOP, `X-Frame-Options`…) e o cache imutável de `/assets/*`.
- **Rewrite de SPA:** qualquer caminho exceto `api/`, `mockServiceWorker.js` e `assets/` volta para `index.html`, então acesso direto e refresh funcionam em todas as rotas (`/nft/nft_001`, `/cart`, `/checkout`…).
- **Mocks no ar:** o build de demo inclui `public/mockServiceWorker.js` na raiz (escopo `/`); o app renderiza sem esperar o mock, mas as requisições REST e o socket só saem depois de `worker.start()`. Socket.IO e cenários funcionam na URL pública exatamente como no `pnpm dev:mocks`, inclusive `?scenario=` e `window.__mock`.
- `pnpm build` (sem mocks) remove `mockServiceWorker.js` do `dist`; é o build para apontar a uma API real via `VITE_API_BASE_URL`.

Para conferir localmente o que vai ao ar: `pnpm build:demo && pnpm preview`.

## 13. Limitações conhecidas e desvios do Figma

- **Limitações** (token de sessão em `localStorage`, mock multi-aba sem sincronização ao vivo, sem rate limiting e demais itens): [ARCHITECTURE.md §18](ARCHITECTURE.md#18-limitações-conhecidas). Específicas desta documentação: o painel de cenários só existe no build de demonstração e `pnpm visual:compare` mede contra quadros do Figma exportados localmente (não versionados), sem baselines de regressão versionadas.
- **Desvios do Figma e substituições de assets** (sem frame tablet, só tema escuro, login social inerte, campos de carteira travados no checkout, itens fora do escopo marcados como "em breve" e demais): [ARCHITECTURE.md §16](ARCHITECTURE.md#16-desvios-do-figma-e-substituições-de-assets).
- **Decisões de UX:** [ARCHITECTURE.md §17](ARCHITECTURE.md#17-decisões-de-ux).
- Fora do escopo do desafio e não implementados: páginas editoriais, suporte, atividade, ofertas e downloads; esses links aparecem desabilitados com "(em breve)" e nunca simulam sucesso.
