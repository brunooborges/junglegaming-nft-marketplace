import { sha256Hex } from '@/lib/hash'

/** Recibo determinístico (contracts §3): `txHash = 0x + SHA-256(orderId)`; bloco derivado do hash. */

const BLOCK_BASE = 19_000_000
const BLOCK_SPAN = 1_000_000

export async function txHashFor(orderId: string): Promise<string> {
  return `0x${await sha256Hex(orderId)}`
}

export function blockNumberFor(txHash: string): number {
  return BLOCK_BASE + (parseInt(txHash.slice(2, 10), 16) % BLOCK_SPAN)
}

export function explorerPathFor(txHash: string): string {
  return `/explorer/tx/${txHash}`
}
