/**
 * Substitui o pacote `ws` nos testes (alias em `vite.config.ts`): o `engine.io-client` em Node abre
 * o socket com `ws`, que o MSW não intercepta (o upgrade HTTP não entrega mensagens). Delegar à
 * classe global `WebSocket` (a que o `msw/node` patcha) reproduz o que o navegador faz.
 * A classe é resolvida a cada `new`, depois de `server.listen()`.
 */
export const WebSocket = function WebSocketShim(
  url: string,
  protocols?: string | string[],
): WebSocket {
  return new globalThis.WebSocket(url, protocols)
} as unknown as typeof globalThis.WebSocket
