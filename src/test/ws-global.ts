export const WebSocket = function WebSocketShim(
  url: string,
  protocols?: string | string[],
): WebSocket {
  return new globalThis.WebSocket(url, protocols)
} as unknown as typeof globalThis.WebSocket
