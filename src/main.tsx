import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { enableMocks } from '@/mocks/enable'
import './index.css'

async function bootstrap(): Promise<void> {
  const container = document.getElementById('root')
  if (!container) throw new Error('Elemento #root não encontrado em index.html')

  try {
    await enableMocks()
  } catch (error: unknown) {
    console.error('Falha ao iniciar o MSW; seguindo sem mocks.', error)
  }

  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void bootstrap()
