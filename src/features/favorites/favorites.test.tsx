import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { FavoritesSchema } from '@/contracts'
import { INTENT_KEY } from '@/features/auth'
import { request } from '@/lib/http/client'
import { qk } from '@/lib/query-keys'
import { setupMockServer } from '@/mocks/test/server'
import { createFakeSession } from '@/test/fake-session'
import { authenticatedSession, gate, renderWithProviders } from '@/test/render-with-providers'
import { useApplyPendingFavorite, useFavorite } from './index'

const kit = setupMockServer()
const { app, server, identity } = kit

afterEach(() => {
  sessionStorage.clear()
})

function Probe({ nftId }: { nftId: string }) {
  const favorite = useFavorite(nftId)
  return (
    <button
      type="button"
      aria-pressed={favorite.isFavorite}
      aria-busy={favorite.isPending}
      disabled={favorite.isLoading}
      onClick={favorite.toggle}
    >
      Favoritar
    </button>
  )
}

function ApplyIntent({ nftId }: { nftId: string }) {
  useApplyPendingFavorite(nftId)
  return <Probe nftId={nftId} />
}

const serverFavorites = () => request(FavoritesSchema, { url: '/me/favorites' })

/** O que o PUT real faria no servidor: as respostas controladas dos testes precisam persistir também. */
function persistFavorite(nftId: string): void {
  app.db.transaction((draft) => {
    const user = 'usr_a'
    const current = draft.favorites[user] ?? []
    draft.favorites[user] = [{ nftId, addedAt: new Date().toISOString() }, ...current]
  })
}

async function renderReady(nftId: string, session = authenticatedSession(kit, 'a')) {
  const rendered = await renderWithProviders(<Probe nftId={nftId} />, { session })
  const button = screen.getByRole('button', { name: 'Favoritar' })
  await waitFor(() => {
    expect(button).toBeEnabled()
  })
  return { ...rendered, button }
}

const OTHER_USER = {
  status: 'authenticated',
  identity: { userId: 'usr_b', token: 'tok-b', expiresAt: '2099-01-01T00:00:00.000Z' },
} as const

describe('useFavorite as an authenticated user', () => {
  it('reflects the favorites stored for the user', async () => {
    const { button } = await renderReady('nft_001')

    expect(button).toHaveAttribute('aria-pressed', 'true')
  })

  it('is not a favorite when the user did not favorite the NFT', async () => {
    const { button } = await renderReady('nft_002')

    expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  it('updates optimistically, before the server answers, then confirms with the server list', async () => {
    const user = userEvent.setup()
    const hold = gate()
    const { button, queryClient } = await renderReady('nft_002')
    server.use(
      http.put('*/api/me/favorites/:nftId', async ({ params }) => {
        await hold.opened
        persistFavorite(String(params.nftId))
        return HttpResponse.json({ nftIds: [params.nftId, 'nft_001', 'nft_003', 'nft_010'] })
      }),
    )

    await user.click(button)

    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(queryClient.getQueryData(qk.favorites('usr_a'))).toEqual({
      nftIds: ['nft_002', 'nft_001', 'nft_003', 'nft_010'],
    })
    hold.release()
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText('Adicionado aos favoritos.')).toBeInTheDocument()
  })

  it('persists the favorite on the server', async () => {
    const user = userEvent.setup()
    const { button } = await renderReady('nft_002')

    await user.click(button)

    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })
    expect((await serverFavorites()).nftIds).toContain('nft_002')
  })

  it('removes a favorite and announces it', async () => {
    const user = userEvent.setup()
    const { button } = await renderReady('nft_001')

    await user.click(button)

    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(await screen.findByText('Removido dos favoritos.')).toBeInTheDocument()
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })
    expect((await serverFavorites()).nftIds).not.toContain('nft_001')
  })

  it('rolls back and announces the error when the server fails (favorite-fail)', async () => {
    const user = userEvent.setup()
    const { button, queryClient } = await renderReady('nft_002')
    app.control.setScenarios(['favorite-fail'])

    await user.click(button)

    expect(await screen.findByText(/Não foi possível adicionar aos favoritos/)).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(queryClient.getQueryData(qk.favorites('usr_a'))).toEqual({
      nftIds: ['nft_001', 'nft_003', 'nft_010'],
    })
    expect(screen.queryByText('Adicionado aos favoritos.')).not.toBeInTheDocument()
  })

  it('rolls a failed removal back to favorite', async () => {
    const user = userEvent.setup()
    const { button } = await renderReady('nft_001')
    app.control.setScenarios(['favorite-fail'])

    await user.click(button)

    expect(await screen.findByText(/Não foi possível remover dos favoritos/)).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-pressed', 'true')
  })

  it('offers "Tentar novamente" on the error toast and recovers', async () => {
    const user = userEvent.setup()
    const { button } = await renderReady('nft_002')
    app.control.setScenarios(['favorite-fail'])
    await user.click(button)
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
    app.control.setScenarios([])

    await user.click(retry)

    await waitFor(() => {
      expect(button).toHaveAttribute('aria-pressed', 'true')
    })
    expect(await screen.findByText('Adicionado aos favoritos.')).toBeInTheDocument()
  })

  it('ignores a second click while the first request is in flight', async () => {
    const user = userEvent.setup()
    const hold = gate()
    let calls = 0
    const { button } = await renderReady('nft_002')
    server.use(
      http.put('*/api/me/favorites/:nftId', async ({ params }) => {
        calls += 1
        await hold.opened
        persistFavorite(String(params.nftId))
        return HttpResponse.json({ nftIds: [params.nftId, 'nft_001', 'nft_003', 'nft_010'] })
      }),
      http.delete('*/api/me/favorites/:nftId', () => {
        calls += 1
        return HttpResponse.json({ nftIds: [] })
      }),
    )

    await user.click(button)
    await user.click(button)
    hold.release()

    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })
    expect(calls).toBe(1)
    expect(button).toHaveAttribute('aria-pressed', 'true')
  })

  it('does not write the cache of a user who left while the request was in flight (S7-o)', async () => {
    const user = userEvent.setup()
    const hold = gate()
    const { button, queryClient, session } = await renderReady('nft_002')
    server.use(
      http.put('*/api/me/favorites/:nftId', async () => {
        await hold.opened
        return HttpResponse.json({ nftIds: ['nft_002'] })
      }),
    )
    await user.click(button)

    // A sessão vira outra e a limpeza do gerenciador remove o escopo de A antes da resposta chegar.
    act(() => {
      session.setState(OTHER_USER)
    })
    queryClient.removeQueries({ queryKey: qk.userScope('usr_a') })
    hold.release()
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })

    expect(queryClient.getQueryData(qk.favorites('usr_a'))).toBeUndefined()
    expect(screen.queryByText('Adicionado aos favoritos.')).not.toBeInTheDocument()
  })

  it('does not roll back into the cache of a user who left either (S7-o)', async () => {
    const user = userEvent.setup()
    const hold = gate()
    const { button, queryClient, session } = await renderReady('nft_002')
    server.use(
      http.put('*/api/me/favorites/:nftId', async () => {
        await hold.opened
        return HttpResponse.json(
          { error: { code: 'SERVICE_UNAVAILABLE', message: 'x', status: 503 } },
          { status: 503 },
        )
      }),
    )
    await user.click(button)
    act(() => {
      session.setState(OTHER_USER)
    })
    queryClient.removeQueries({ queryKey: qk.userScope('usr_a') })
    hold.release()
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false')
    })

    expect(queryClient.getQueryData(qk.favorites('usr_a'))).toBeUndefined()
    expect(screen.queryByText(/Não foi possível adicionar/)).not.toBeInTheDocument()
  })
})

describe('useFavorite as a guest (D2)', () => {
  it('stores the intent and sends the guest to the login with a redirect back, without calling the API', async () => {
    const user = userEvent.setup()
    identity.asGuest()
    let calls = 0
    server.use(
      http.put('*/api/me/favorites/:nftId', () => {
        calls += 1
        return HttpResponse.json({ nftIds: [] })
      }),
    )
    const { router } = await renderWithProviders(<Probe nftId="nft_002" />, {
      path: '/nft/nft_002?x=1',
      session: createFakeSession(),
    })

    const button = screen.getByRole('button', { name: 'Favoritar' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await user.click(button)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toEqual({ redirect: '/nft/nft_002?x=1' })
    expect(JSON.parse(sessionStorage.getItem(INTENT_KEY) ?? 'null')).toEqual({
      type: 'favorite',
      nftId: 'nft_002',
      redirect: '/nft/nft_002?x=1',
    })
    expect(calls).toBe(0)
  })
})

describe('useApplyPendingFavorite (D2 after login)', () => {
  function storeIntent(nftId: string, redirect: string) {
    sessionStorage.setItem(INTENT_KEY, JSON.stringify({ type: 'favorite', nftId, redirect }))
  }

  async function renderApply(path: string, session = authenticatedSession(kit, 'a')) {
    return renderWithProviders(<ApplyIntent nftId="nft_002" />, { path, session })
  }

  it('applies the favorite and announces it when the redirect matches the page', async () => {
    storeIntent('nft_002', '/nft/nft_002')
    await renderApply('/nft/nft_002')

    expect(await screen.findByText('Adicionado aos favoritos.')).toBeInTheDocument()
    expect(sessionStorage.getItem(INTENT_KEY)).toBeNull()
    expect((await serverFavorites()).nftIds).toContain('nft_002')
    expect(screen.getByRole('button', { name: 'Favoritar' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('applies it once: a second mount finds nothing left', async () => {
    storeIntent('nft_002', '/nft/nft_002')
    const session = authenticatedSession(kit, 'a')
    const first = await renderApply('/nft/nft_002', session)
    await screen.findByText('Adicionado aos favoritos.')
    first.unmount()
    let puts = 0
    server.use(
      http.put('*/api/me/favorites/:nftId', () => {
        puts += 1
        return HttpResponse.json({ nftIds: [] })
      }),
    )

    await renderApply('/nft/nft_002', session)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Favoritar' })).toBeEnabled()
    })

    expect(puts).toBe(0)
  })

  it('discards the intent when the login came from another flow (redirect differs)', async () => {
    storeIntent('nft_002', '/nft/nft_002')
    await renderApply('/nft/nft_002?utm=other')

    await waitFor(() => {
      expect(sessionStorage.getItem(INTENT_KEY)).toBeNull()
    })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Favoritar' })).toBeEnabled()
    })
    expect(screen.getByRole('button', { name: 'Favoritar' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.queryByText('Adicionado aos favoritos.')).not.toBeInTheDocument()
  })

  it('discards the intent of another NFT', async () => {
    storeIntent('nft_005', '/nft/nft_002')
    await renderApply('/nft/nft_002')

    await waitFor(() => {
      expect(sessionStorage.getItem(INTENT_KEY)).toBeNull()
    })
    expect(screen.queryByText('Adicionado aos favoritos.')).not.toBeInTheDocument()
  })

  it('discards the intent when the user is back as a guest (login cancelled)', async () => {
    storeIntent('nft_002', '/nft/nft_002')
    await renderApply('/nft/nft_002', createFakeSession())

    await waitFor(() => {
      expect(sessionStorage.getItem(INTENT_KEY)).toBeNull()
    })
  })

  it('waits while the session is still being restored', async () => {
    storeIntent('nft_002', '/nft/nft_002')
    await renderApply('/nft/nft_002', createFakeSession({ status: 'restoring' }))

    expect(sessionStorage.getItem(INTENT_KEY)).not.toBeNull()
  })

  it('ignores a corrupted intent', async () => {
    sessionStorage.setItem(INTENT_KEY, '{not json')
    await renderApply('/nft/nft_002')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Favoritar' })).toBeEnabled()
    })
    expect(screen.queryByText('Adicionado aos favoritos.')).not.toBeInTheDocument()
  })

  it('announces a failure and keeps the NFT out of the favorites when applying fails', async () => {
    storeIntent('nft_002', '/nft/nft_002')
    app.control.setScenarios(['favorite-fail'])
    await renderApply('/nft/nft_002')

    expect(await screen.findByText(/Não foi possível adicionar aos favoritos/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Favoritar' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })
})
