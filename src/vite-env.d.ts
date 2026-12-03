/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base da API REST. Padrão: `/api`. */
  readonly VITE_API_BASE_URL?: string
  /** `'true'` liga o MSW (Service Worker) antes do primeiro render. */
  readonly VITE_ENABLE_MOCKS?: string
  /** URL do servidor Socket.IO */
  readonly VITE_SOCKET_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
