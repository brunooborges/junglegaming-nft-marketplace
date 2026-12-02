import { act, render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { Toaster } from './sonner'

describe('Toaster', () => {
  it('announces toasts through a polite live region labelled in pt-BR', async () => {
    render(<Toaster />)

    act(() => {
      toast.success('Favorito salvo')
    })

    const message = await screen.findByText('Favorito salvo')
    const region = message.closest('[aria-live]')
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toHaveAttribute('aria-label', expect.stringContaining('Notificações'))
  })

  it('labels the region without the keyboard shortcut hint', async () => {
    render(<Toaster />)
    act(() => {
      toast.success('Favorito salvo')
    })

    const region = (await screen.findByText('Favorito salvo')).closest('[aria-live]')
    expect(region).toHaveAttribute('aria-label', 'Notificações')
  })

  it('labels the close button in pt-BR', async () => {
    render(<Toaster />)
    act(() => {
      toast.success('Favorito salvo')
    })

    expect(await screen.findByRole('button', { name: 'Fechar notificação' })).toBeInTheDocument()
  })

  it('keeps the pt-BR close label when the caller passes its own toastOptions', async () => {
    render(<Toaster toastOptions={{ duration: 6000 }} />)
    act(() => {
      toast.success('Favorito salvo')
    })

    expect(await screen.findByRole('button', { name: 'Fechar notificação' })).toBeInTheDocument()
  })

  it('lets the caller override the close label', async () => {
    render(<Toaster toastOptions={{ closeButtonAriaLabel: 'Dispensar' }} />)
    act(() => {
      toast.success('Favorito salvo')
    })

    expect(await screen.findByRole('button', { name: 'Dispensar' })).toBeInTheDocument()
  })
})
