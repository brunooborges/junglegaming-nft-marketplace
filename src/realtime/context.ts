import { createContext } from 'react'
import type { RealtimeController } from './controller'

export const RealtimeContext = createContext<RealtimeController | null>(null)
