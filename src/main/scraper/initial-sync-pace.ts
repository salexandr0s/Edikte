const FASTEST_SPACING_MS = Math.ceil(1_000 / 9)

// A reply taking 125 ms or more leaves at least four quick replies before top speed.
function streakLimit(elapsedMs: number): number {
  if (elapsedMs >= 500) return 0
  if (elapsedMs >= 250) return 3
  if (elapsedMs >= 125) return 6
  return 10
}

/** One import shares a request queue. Each host earns a faster pace independently. */
export class InitialSyncPace {
  readonly #streaks = new Map<string, number | 'disabled'>()

  spacingMs(host: string): number {
    const streak = this.#streaks.get(host) ?? 0
    if (streak === 'disabled' || streak === 0) return 1_000
    if (streak < 3) return 500
    if (streak < 6) return 250
    return streak < 10 ? 125 : FASTEST_SPACING_MS
  }

  success(host: string, elapsedMs: number): void {
    const streak = this.#streaks.get(host) ?? 0
    if (streak === 'disabled') return
    this.#streaks.set(host, Math.min(streak + 1, streakLimit(elapsedMs)))
  }

  failure(host: string): void {
    this.#streaks.set(host, 'disabled')
  }
}
