import { useEffect, useState } from 'react'

export function useResource(url) {
  const [result, setResult] = useState({})
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error('Request failed')
        const data = await response.json()
        if (!controller.signal.aborted) setResult({ url, data })
      } catch {
        if (!controller.signal.aborted) setResult({ url, failed: true })
      }
    }
    load()
    return () => controller.abort()
  }, [url, attempt])
  return {
    ...(result.url === url ? result : {}),
    retry() {
      setResult({})
      setAttempt(n => n + 1)
    }
  }
}
