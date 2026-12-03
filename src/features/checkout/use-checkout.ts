import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  type CreateOrderRequest,
  type Order,
  type Quote,
  type Wallet,
  type WalletConnection,
  type WalletSelection,
} from '@/contracts'
import {
  blockingIssues,
  describeQuoteIssue,
  quoteKeyParams,
  useCart,
  useCartOwner,
  useQuote,
  type QuoteTarget,
} from '@/features/cart'
import { fetchOrder, usePendingOrders } from '@/features/orders'
import { isApiError } from '@/lib/http/api-error'
import { qk } from '@/lib/query-keys'
import { beginAttempt, markOrder, markSubmitted, releaseAttempt, type Attempt } from './attempt'
import { createOrder, createWalletConnection } from './api'
import { createDraftStore, emptyDraft, type CheckoutDraft, type DraftStore } from './draft'
import {
  mapServerFieldErrors,
  emptyWalletFields,
  prefillForm,
  validateCheckoutForm,
  walletFieldsOf,
  type CheckoutFormValues,
  type FormErrors,
  type FormField,
  type FormValidation,
  type WalletMode,
} from './form'
import { pickPendingOrder } from './pending-order'
import { connectionQueryOptions, profileQueryOptions, walletsQueryOptions } from './queries'
import { useCheckoutDraft } from './use-checkout-draft'
import { useQuoteReview } from './use-quote-review'
import { isDefinitiveRejection, runSubmission, type SubmitOutcome } from './submit'

export type Stage = 'editing' | 'connecting' | 'submitting' | 'resuming'

export type Notice =
  | { kind: 'wallet-rejected' }
  | { kind: 'failed' }
  | { kind: 'rejected' }
  | { kind: 'blocked'; messages: string[] }
  | { kind: 'quote-changed'; reason: 'stale' | 'expired' | 'params' | 'key-reused' }
  | { kind: 'invalid' }

export type ConnectionStatus = 'none' | 'connected' | 'disconnected'

export interface CheckoutController {
  status: 'loading' | 'ready' | 'error'
  retryLoad: () => void
  userId: string
  wallets: Wallet[]
  selectedWallet: Wallet | null
  mode: WalletMode
  useOther: boolean
  setUseOther: (value: boolean) => void
  selectWallet: (walletId: string) => void

  form: CheckoutFormValues
  setField: (field: FormField, value: string) => void
  errors: FormErrors

  focusRequest: { field: FormField; n: number } | null
  quote: Quote | undefined
  isQuoteStale: boolean
  quoteFailed: boolean
  changes: string[]
  acceptChanges: () => void
  stage: Stage

  isFrozen: boolean

  isLocked: boolean
  notice: Notice | null
  connection: ConnectionStatus

  blockers: string[]
  canConfirm: boolean
  confirm: () => void
  retry: () => void

  pendingOrder: Order | undefined
  hasLines: boolean
}

function selectionOf(
  mode: WalletMode,
  wallet: Wallet | null,
  oneOff: FormValidation,
): WalletSelection | null {
  if (mode.kind === 'saved' && wallet !== null) return { kind: 'saved', walletId: wallet.id }
  if (oneOff.ok && oneOff.oneOff !== undefined) {
    return { kind: 'oneOff', wallet: oneOff.oneOff }
  }
  return null
}

export function useCheckout(userId: string, draftStore?: DraftStore): CheckoutController {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const owner = useCartOwner()
  const cartQuery = useCart()
  const walletsQuery = useQuery(walletsQueryOptions(userId))
  const profileQuery = useQuery(profileQueryOptions(userId))
  const pending = usePendingOrders(userId)

  const [store] = useState(() => draftStore ?? createDraftStore(userId))
  const wallets = walletsQuery.data?.items ?? []
  const isLoaded = walletsQuery.isSuccess && profileQuery.isSuccess && cartQuery.isSuccess
  const hasFailed = walletsQuery.isError || profileQuery.isError || cartQuery.isError

  const primary = wallets[0] ?? null
  const prefill: CheckoutDraft | null = isLoaded
    ? {
        ...emptyDraft(),
        form: prefillForm(profileQuery.data, primary),
        walletId: primary?.id ?? null,
      }
    : null
  const { draft, persist, reset: resetDraft } = useCheckoutDraft(store, prefill)
  const attemptRef = useRef<Attempt | null>(draft?.attempt ?? null)
  const [isFrozen, setFrozen] = useState(draft?.attempt?.state === 'submitted')
  const [stage, setStage] = useState<Stage>('editing')
  const [errors, setErrors] = useState<FormErrors>({})
  const [notice, setNotice] = useState<Notice | null>(null)
  const [focusRequest, setFocusRequest] = useState<CheckoutController['focusRequest']>(null)
  const [connectionId, setConnectionId] = useState<string | null>(
    draft?.attempt?.request?.connectionId ?? null,
  )
  const busy = useRef(false)

  const current = draft ?? emptyDraft()

  const useOther = current.useOther || wallets.length === 0
  const selectedWallet = useOther
    ? null
    : (wallets.find((wallet) => wallet.id === current.walletId) ?? wallets[0] ?? null)
  const mode: WalletMode = useOther ? { kind: 'oneOff' } : { kind: 'saved' }
  const form: CheckoutFormValues = {
    ...current.form,
    ...(selectedWallet === null ? {} : walletFieldsOf(selectedWallet)),
  }

  const validation = validateCheckoutForm(form, mode)
  const selection = selectionOf(mode, selectedWallet, validation)
  const network = selectedWallet?.network ?? (form.network === '' ? undefined : form.network)
  const target: QuoteTarget = { network, wallet: selection ?? undefined }
  const quoteState = useQuote(owner, cartQuery.data, target, {
    enabled: !isFrozen && stage === 'editing',
    refetchAtExpiry: true,
  })
  const { quote, isStale } = quoteState

  const isRefreshing = isStale || quoteState.isFetching
  const review = useQuoteReview(isStale ? undefined : quote)

  const connectionQuery = useQuery({
    ...connectionQueryOptions(userId, connectionId ?? ''),
    enabled: connectionId !== null,
  })
  const connection: ConnectionStatus =
    connectionId === null || connectionQuery.data === undefined
      ? 'none'
      : connectionQuery.data.status

  function saveAttempt(attempt: Attempt | null): void {
    attemptRef.current = attempt
    persist({ attempt })
    setFrozen(attempt?.state === 'submitted')
  }

  function setField(field: FormField, value: string): void {
    persist((previous) => ({ form: { ...previous.form, [field]: value } }))
    if (errors[field] !== undefined) {
      setErrors(Object.fromEntries(Object.entries(errors).filter(([key]) => key !== field)))
    }
  }

  function applyOutcome(outcome: SubmitOutcome, attempt: Attempt): void {
    switch (outcome.kind) {
      case 'created': {
        const order = outcome.order
        queryClient.setQueryData(qk.orders.detail(userId, order.id), order)
        saveAttempt(markOrder({ ...attempt, request: outcome.request }, order.id))
        setStage('editing')
        void navigate({ to: '/orders/$orderId', params: { orderId: order.id } })
        return
      }
      case 'unauthenticated':
        setStage('editing')
        return
      case 'failed':
        setStage('editing')
        setNotice({ kind: 'failed' })
        return
      case 'rejected':
        saveAttempt(releaseAttempt(attempt))
        void queryClient.invalidateQueries({ queryKey: [...owner, 'quote'] })
        setNotice({ kind: 'rejected' })
        setStage('editing')
        return
      case 'quote-changed':
        saveAttempt(releaseAttempt(attempt))
        if (outcome.quote !== null) {
          queryClient.setQueryData(
            qk.quote(owner, quoteKeyParams(outcome.quote.cartVersion, target)),
            outcome.quote,
          )
        } else {
          void queryClient.invalidateQueries({ queryKey: [...owner, 'quote'] })
        }
        setNotice({ kind: 'quote-changed', reason: outcome.reason })
        setStage('editing')
        return
      case 'blocked':
        saveAttempt(releaseAttempt(attempt))
        void queryClient.invalidateQueries({ queryKey: [...owner, 'quote'] })
        setNotice({ kind: 'blocked', messages: outcome.issues.map(describeQuoteIssue) })
        setStage('editing')
        return
      case 'wallet-rejected':
        saveAttempt(releaseAttempt(attempt))
        setNotice({ kind: 'wallet-rejected' })
        setStage('editing')
        return
      case 'invalid':
        saveAttempt(releaseAttempt(attempt))
        setErrors(mapServerFieldErrors(outcome.fieldErrors))
        setNotice({ kind: 'invalid' })
        setStage('editing')
        return
    }
  }

  async function send(attempt: Attempt): Promise<void> {
    const frozen = attempt.request
    if (frozen === null) {
      saveAttempt(releaseAttempt(attempt))
      setStage('editing')
      return
    }
    setStage('submitting')
    setNotice(null)
    const outcome = await runSubmission(
      {
        createOrder,
        connect: async (wallet) => {
          const created = await createWalletConnection(wallet)
          queryClient.setQueryData(qk.walletConnection(userId, created.id), created)
          setConnectionId(created.id)
          return created
        },
      },
      attempt.idempotencyKey,
      frozen,
      {
        onRequest: (request) => {
          saveAttempt({ ...attempt, request })
        },
      },
    )
    applyOutcome(outcome, attemptRef.current ?? attempt)
  }

  function discardDraft(): void {
    attemptRef.current = null
    setFrozen(false)
    setConnectionId(null)
    resetDraft()
  }

  async function resume(attempt: Attempt): Promise<void> {
    if (attempt.orderId === null) {
      await send(attempt)
      return
    }
    setStage('resuming')
    try {
      const order = await fetchOrder(attempt.orderId)
      queryClient.setQueryData(qk.orders.detail(userId, order.id), order)
      if (order.status === 'pending') {
        setStage('editing')
        void navigate({ to: '/orders/$orderId', params: { orderId: order.id } })
        return
      }

      discardDraft()
      setStage('editing')
    } catch (error) {
      if (!isDefinitiveRejection(error)) {
        setStage('editing')
        setNotice({ kind: 'failed' })
        return
      }
      saveAttempt(releaseAttempt(attempt))
      setStage('editing')
    }
  }

  const resumed = useRef(false)
  useEffect(() => {
    const attempt = attemptRef.current
    if (resumed.current || attempt?.state !== 'submitted') return
    resumed.current = true
    void resume(attempt)

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function runConfirm(): Promise<void> {
    if (isFrozen || stage !== 'editing') return
    if (!validation.ok) {
      setErrors(validation.errors)
      setFocusRequest((previous) => ({ field: validation.first, n: (previous?.n ?? 0) + 1 }))
      return
    }
    if (quote === undefined || isRefreshing || selection === null || quote.network === null) return
    if (!quote.isPurchasable || review.pendingChange) return

    setErrors({})
    setNotice(null)
    const attempt = beginAttempt(attemptRef.current, quote)
    saveAttempt(attempt)

    let connected: WalletConnection | undefined
    if (connection === 'connected' && connectionQuery.data?.walletKey === quote.walletKey) {
      connected = connectionQuery.data
    } else {
      setStage('connecting')
      try {
        connected = await createWalletConnection(selection)
        queryClient.setQueryData(qk.walletConnection(userId, connected.id), connected)
        setConnectionId(connected.id)
      } catch (error) {
        setStage('editing')
        if (isApiError(error) && error.code === 'WALLET_REJECTED') {
          setNotice({ kind: 'wallet-rejected' })
        } else {
          setNotice({ kind: 'failed' })
        }
        return
      }
    }

    const request: CreateOrderRequest = {
      quoteId: quote.id,
      wallet: selection,
      connectionId: connected.id,
      network: quote.network,
      collector: validation.collector,
    }
    const submitted = markSubmitted(attempt, request)
    saveAttempt(submitted)
    await send(submitted)
  }

  function startOnce(run: () => Promise<void>): void {
    if (busy.current) return
    busy.current = true
    void run().finally(() => {
      busy.current = false
    })
  }

  const hasLines = (quote?.lines.length ?? 0) > 0
  const blockers = quote === undefined ? [] : blockingIssues(quote).map(describeQuoteIssue)

  const canConfirm =
    stage === 'editing' &&
    !isFrozen &&
    quote !== undefined &&
    (!isRefreshing || !validation.ok) &&
    hasLines &&
    blockers.length === 0 &&
    !review.pendingChange

  return {
    status: hasFailed ? 'error' : isLoaded && draft !== null ? 'ready' : 'loading',
    retryLoad: () => {
      void walletsQuery.refetch()
      void profileQuery.refetch()
      void cartQuery.refetch()
    },
    userId,
    wallets,
    selectedWallet,
    mode,
    useOther,
    setUseOther: (value) => {
      persist((previous) => ({
        useOther: value,
        form: value ? { ...previous.form, ...emptyWalletFields() } : previous.form,
      }))
    },
    selectWallet: (walletId) => {
      persist({ walletId })
    },
    form,
    setField,
    errors,
    focusRequest,
    quote,
    isQuoteStale: isRefreshing,
    quoteFailed: quoteState.isError && quote === undefined,
    changes: review.changes,
    acceptChanges: review.accept,
    stage,
    isFrozen,
    isLocked: isFrozen || stage !== 'editing',
    notice,
    connection,
    blockers,
    canConfirm,
    confirm: () => {
      startOnce(runConfirm)
    },
    retry: () => {
      startOnce(async () => {
        const attempt = attemptRef.current
        if (attempt?.state === 'submitted') await resume(attempt)
      })
    },
    pendingOrder: pickPendingOrder(pending.data?.items ?? [], current.attempt?.orderId ?? null),
    hasLines,
  }
}
