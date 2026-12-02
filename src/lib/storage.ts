import type * as z from 'zod'

/**
 * Leitura e escrita de JSON validado no `Storage`. Nunca lança: armazenamento ausente, bloqueado
 * (modo privado), cheio, JSON corrompido ou valor fora do schema viram "sem valor" (o valor ruim é
 * apagado). Quem guarda sessão não pode derrubar o app por causa do navegador.
 */

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface JsonStore<S extends z.ZodType> {
  read: () => z.output<S> | null
  write: (value: z.input<S>) => void
  clear: () => void
}

/** `window.localStorage` pode lançar só de ser lido (bloqueado pelo navegador): devolve `null`. */
export function safeStorage(kind: 'local' | 'session'): Storage | null {
  try {
    if (typeof window === 'undefined') return null
    return kind === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function createJsonStore<S extends z.ZodType>(
  storage: StorageLike | null,
  key: string,
  schema: S,
): JsonStore<S> {
  function clear(): void {
    try {
      storage?.removeItem(key)
    } catch {
      // Armazenamento indisponível: não há o que limpar.
    }
  }

  return {
    read() {
      let raw: string | null
      try {
        raw = storage?.getItem(key) ?? null
      } catch {
        return null
      }
      if (raw === null) return null

      let json: unknown
      try {
        json = JSON.parse(raw)
      } catch {
        clear()
        return null
      }
      const parsed = schema.safeParse(json)
      if (!parsed.success) {
        clear()
        return null
      }
      return parsed.data
    },
    write(value) {
      try {
        storage?.setItem(key, JSON.stringify(value))
      } catch {
        // Cota cheia ou armazenamento bloqueado: a sessão vale só até o recarregamento.
      }
    },
    clear,
  }
}
