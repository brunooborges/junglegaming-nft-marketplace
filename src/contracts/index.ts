/**
 * Contratos de transporte (docs/contracts.md): schemas Zod + tipos inferidos.
 * Consumidos pelo cliente (Axios → Zod → Query) e pelos handlers MSW. Depende só de `zod`.
 */
export * from './auth'
export * from './cart'
export * from './catalog'
export * from './common'
export * from './error-details'
export * from './errors'
export * from './events'
export * from './favorites'
export * from './mock-control'
export * from './order'
export * from './profile'
export * from './quote'
export * from './wallet'
