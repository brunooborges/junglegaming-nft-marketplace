import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { StrictMode, useEffect, useState, type ReactNode } from 'react'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it } from 'vitest'
import { NftDetailSchema } from '@/contracts'
import { request } from '@/lib/http/client'
import { qk } from '@/lib/query-keys'
import { setupMockServer } from '@/mocks/test/server'
import { eventually, settle } from '@/mocks/test/socket-client'
import { RealtimeProvider } from './RealtimeProvider'
import { useRealtimeStatus } from './hooks'
import { createSocketManager, type SocketManager } from './socket'

/**
 * Provider React com `socket.io-client` real atrás do msw/node. O socket pertence ao gerenciador (fora
 * do React, dono: o módulo de sessão); o provider só liga e desliga listeners, e isso precisa resistir
 * ao efeito duplo do StrictMode (abre, fecha, abre) sem deixar listeners nem conexão pela metade.
 */

const { app } = setupMockServer()

const NFT = 'nft_001'
const EVENTS = ['nft.updated', 'order.updated', 'wallet.disconnected'] as const
const guestSession = { getState: () => ({ identity: null }) }

const managers: SocketManager[] = []
function manager(): SocketManager {
  const created = createSocketManager({ url: window.location.origin })
  managers.push(created)
  return created
}
afterEach(() => {
  for (const created of managers.splice(0)) created.disconnect()
})

function Providers({ sockets, children }: { sockets: SocketManager; children?: ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  return (
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RealtimeProvider sockets={sockets} session={guestSession}>
          {children}
          <Toaster />
        </RealtimeProvider>
      </QueryClientProvider>
    </StrictMode>
  )
}

const listenerCounts = (sockets: SocketManager) =>
  EVENTS.map((type) => sockets.current()?.listeners(type).length ?? -1)

function Viewer() {
  const { data } = useQuery({
    queryKey: qk.nft.detail(NFT),
    queryFn: () => request(NftDetailSchema, { url: `/nfts/${NFT}` }),
  })
  return <p>{data ? `preço ${data.editions[0]?.price ?? ''}` : 'carregando'}</p>
}

function Status() {
  return <p>conexão: {useRealtimeStatus()}</p>
}

describe('RealtimeProvider under StrictMode', () => {
  it('keeps exactly one listener per event across the double effect, and none after unmount', () => {
    const sockets = manager()
    sockets.connect(null)

    const view = render(<Providers sockets={sockets} />)

    expect(listenerCounts(sockets)).toEqual([1, 1, 1])
    view.unmount()
    expect(listenerCounts(sockets)).toEqual([0, 0, 0])
  })

  it('survives a socket that is opened and closed by the same double effect (no half-open connection)', async () => {
    const sockets = manager()
    function OpensTheSocket() {
      useEffect(() => {
        sockets.connect(null)
        return () => {
          sockets.disconnect()
        }
      }, [])
      return null
    }

    const view = render(
      <Providers sockets={sockets}>
        <OpensTheSocket />
      </Providers>,
    )

    await eventually(() => sockets.current()?.connected === true)
    await settle()
    // Um único socket vivo no servidor: o aberto e fechado na hora não ficou pendurado.
    expect(app.socket.size()).toBe(1)
    expect(listenerCounts(sockets)).toEqual([1, 1, 1])

    view.unmount()
    await eventually(() => app.socket.size() === 0)
    expect(sockets.current()).toBeNull()
  })

  it('opening and closing the socket right away leaves nothing connected on the server', async () => {
    const sockets = manager()
    render(<Providers sockets={sockets} />)

    sockets.connect(null)
    sockets.disconnect()
    await settle()

    expect(app.socket.size()).toBe(0)
    expect(sockets.current()).toBeNull()
  })
})

describe('RealtimeProvider behavior', () => {
  it('patches the viewed NFT and announces it once in the live region, ignoring a duplicate', async () => {
    const sockets = manager()
    render(
      <Providers sockets={sockets}>
        <Viewer />
        <Status />
      </Providers>,
    )
    await screen.findByText(/^preço /)
    sockets.connect(null)
    await screen.findByText('conexão: connected')

    app.control.patchNft(NFT, { editions: [{ id: 'nft_001-1of1', price: '0.55' }] })

    expect(await screen.findByText('preço 0.55')).toBeInTheDocument()
    const notice = await screen.findByText(/^O preço de ".+" mudou, agora a partir de .+ ETH.$/)
    expect(notice).toBeInTheDocument()

    app.socket.duplicateLast()
    app.socket.stale(NFT)
    await settle()
    await waitFor(() => {
      expect(screen.getAllByText(/^O preço de/)).toHaveLength(1)
    })
    expect(screen.getByText('preço 0.55')).toBeInTheDocument()
  })

  it('exposes the connection status to the UI', async () => {
    const sockets = manager()
    render(
      <Providers sockets={sockets}>
        <Status />
      </Providers>,
    )
    expect(screen.getByText('conexão: disconnected')).toBeInTheDocument()

    const socket = sockets.connect(null)
    await screen.findByText('conexão: connected')

    app.socket.disconnect(300)
    await screen.findByText('conexão: disconnected')
    expect(socket.connected).toBe(false)
  })

  it('reports disconnected outside a provider', () => {
    render(<Status />)

    expect(screen.getByText('conexão: disconnected')).toBeInTheDocument()
  })

  it('mirrors the connection status on <html data-realtime> and removes it on unmount', async () => {
    const sockets = manager()
    const view = render(<Providers sockets={sockets} />)
    expect(document.documentElement.dataset.realtime).toBe('disconnected')

    sockets.connect(null)
    await waitFor(() => {
      expect(document.documentElement.dataset.realtime).toBe('connected')
    })

    view.unmount()
    expect(document.documentElement.dataset.realtime).toBeUndefined()
  })
})
