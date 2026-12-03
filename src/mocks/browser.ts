import { setupWorker } from 'msw/browser'
import { createMockApp } from './app'
import { browserAvatarEncoder } from './domain/avatar-browser'

export const app = createMockApp({
  storage: localStorage,
  latency: 'real',
  avatarEncoder: browserAvatarEncoder,
})

export const worker = setupWorker(...app.handlers)
