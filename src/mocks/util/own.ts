/**
 * Leitura por chave própria: `map['constructor']` ou `map['__proto__']` não pode virar um
 * registro "existente" só porque `Object.prototype` tem essa propriedade.
 */
export function getOwn<T>(map: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(map, key) ? map[key] : undefined
}
