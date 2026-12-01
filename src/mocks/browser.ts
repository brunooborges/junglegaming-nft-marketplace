import type { RequestHandler } from 'msw'
import { setupWorker } from 'msw/browser'

/** Os handlers entram no Passo 5; este é o ÚNICO ponto de entrada do worker. */
export const handlers: RequestHandler[] = []

export const worker = setupWorker(...handlers)
