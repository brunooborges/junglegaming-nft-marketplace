import '@/lib/zod-config'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { startSession } from '@/app/session'
import { holdRequestsUntil } from '@/lib/http/client'
import './index.css'

function startMocks(): Promise<void> {
  if (import.meta.env.VITE_ENABLE_MOCKS !== 'true') return Promise.resolve()
  return import('@/mocks/enable')
    .then(({ enableMocks }) => enableMocks(true))
    .catch((error: unknown) => {
      console.error('Falha ao iniciar o MSW; seguindo sem mocks.', error)
    })
}

function afterFirstFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 0)
    })
  })
}

function bootstrap(): void {
  const container = document.getElementById('root')
  if (!container) throw new Error('Elemento #root não encontrado em index.html')

  holdRequestsUntil(afterFirstFrame().then(startMocks))
  void startSession()

  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

bootstrap()
