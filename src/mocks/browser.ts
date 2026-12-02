import { setupWorker } from 'msw/browser'
import { createMockApp } from './app'
import { browserAvatarEncoder } from './domain/avatar-browser'

/** ÚNICO ponto de entrada do worker: o servidor mock (DB em `localStorage`) e seus handlers. */
export const app = createMockApp({
  storage: localStorage,
  latency: 'real',
  avatarEncoder: browserAvatarEncoder,
})

export const worker = setupWorker(...app.handlers)
