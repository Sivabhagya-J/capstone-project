interface RateWindow {
  count: number
  resetAt: number
}

const windows = new Map<string, RateWindow>()

/**
 * Sliding-window rate limiter backed by an in-process Map.
 * Effective for single-instance deployments; for multi-instance
 * (e.g. serverless) replace the Map with a shared store (Redis, KV).
 *
 * Returns true if the request is allowed, false if it should be blocked.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): boolean {
  const now = Date.now()
  const entry = windows.get(key)

  if (!entry || now >= entry.resetAt) {
    windows.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }

  if (entry.count >= limit) return false

  entry.count++
  return true
}
