import { QueryClient } from '@tanstack/react-query'

const STALE_TIME_MS = 30_000
const GC_TIME_MS = 5 * 60_000

/**
 * Padrões do ARCHITECTURE.md §7. A política de retry (só erros transitórios)
 * depende do `ApiError` e entra no Passo 4.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        gcTime: GC_TIME_MS,
        refetchOnWindowFocus: true,
      },
    },
  })
}

export const queryClient = createQueryClient()
