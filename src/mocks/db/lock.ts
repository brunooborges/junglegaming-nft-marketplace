/**
 * Mutex assíncrono. Todo corpo de handler roda sob o lock, depois da latência: o `await` do
 * SHA-256 no meio de `POST /orders` não deixa outra requisição intercalar, então as verificações 3–12
 * de contracts §5.2 são atômicos (duas chaves iguais concorrentes → uma criação e um replay).
 */
export interface AsyncLock {
  run: <T>(task: () => Promise<T> | T) => Promise<T>
}

export function createLock(): AsyncLock {
  let tail: Promise<unknown> = Promise.resolve()
  return {
    run<T>(task: () => Promise<T> | T): Promise<T> {
      const result = tail.then(task)
      // A fila segue mesmo quando uma tarefa falha; o chamador recebe o erro original.
      tail = result.catch(() => undefined)
      return result
    },
  }
}
