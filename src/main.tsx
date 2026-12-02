import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { startSession } from '@/app/session'
import './index.css'

async function bootstrap(): Promise<void> {
  const container = document.getElementById('root')
  if (!container) throw new Error('Elemento #root não encontrado em index.html')

  try {
    // A condição precisa estar aqui, em volta do import dinâmico: só assim o Vite a resolve em
    // build e o chunk do MSW não entra no bundle de produção (verificado em dist/assets).
    if (import.meta.env.VITE_ENABLE_MOCKS === 'true') {
      const { enableMocks } = await import('@/mocks/enable')
      await enableMocks(true)
    }
  } catch (error: unknown) {
    console.error('Falha ao iniciar o MSW; seguindo sem mocks.', error)
  }

  // Sem await: o render não espera o `GET /auth/session`; o `beforeLoad` da raiz espera `ready()`.
  void startSession()

  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void bootstrap()
