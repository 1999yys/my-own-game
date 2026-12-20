export async function checkService(): Promise<boolean> {
  try {
    const res = await fetch('/api/saves', { signal: AbortSignal.timeout(3500) })
    if (!res.ok) return false
    const data: unknown = await res.json()
    return (
      Array.isArray(data) &&
      data.every((row) => typeof row?.name === 'string' && Number.isSafeInteger(row.id))
    )
  } catch {
    return false
  }
}
