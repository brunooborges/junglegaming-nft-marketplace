export interface AsyncLock {
  run: <T>(task: () => Promise<T> | T) => Promise<T>
}

export function createLock(): AsyncLock {
  let tail: Promise<unknown> = Promise.resolve()
  return {
    run<T>(task: () => Promise<T> | T): Promise<T> {
      const result = tail.then(task)

      tail = result.catch(() => undefined)
      return result
    },
  }
}
