/** PRNG determinístico mulberry32 (a mesma semente gera a mesma sequência). */
export interface Prng {
  /** Próximo número em `[0, 1)`. */
  next: () => number
  /** Estado interno, para persistir e retomar a sequência. */
  getState: () => number
}

export function mulberry32(seed: number, state?: number): Prng {
  let current = state ?? seed >>> 0
  return {
    next() {
      current = (current + 0x6d2b79f5) >>> 0
      let t = current
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    },
    getState: () => current,
  }
}

/** Inteiro em `[min, max]` (inclusivo). */
export function intBetween(rng: Prng, min: number, max: number): number {
  return min + Math.floor(rng.next() * (max - min + 1))
}

export function pick<T>(rng: Prng, items: readonly T[]): T {
  const item = items[Math.floor(rng.next() * items.length)]
  if (item === undefined) throw new Error('pick: lista vazia')
  return item
}

/** Fisher-Yates sobre uma cópia. */
export function shuffle<T>(rng: Prng, items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1))
    const a = copy[i] as T
    copy[i] = copy[j] as T
    copy[j] = a
  }
  return copy
}
