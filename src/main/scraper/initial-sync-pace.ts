const SLOW_RESPONSE_MS = 500

/** One import shares a request queue. Each host earns a faster pace independently. */
export class InitialSyncPace {
  readonly #streaks = new Map<string, number | 'disabled'>()

  spacingMs(host: string): number {
    const streak = this.#streaks.get(host) ?? 0
    if (streak === 'disabled' || streak < 2) return 1_000
    return streak < 5 ? 500 : 250
  }

  success(host: string, elapsedMs: number): void {
    const streak = this.#streaks.get(host) ?? 0
    if (streak === 'disabled') return
    this.#streaks.set(host, elapsedMs < SLOW_RESPONSE_MS ? streak + 1 : 0)
  }

  failure(host: string): void {
    this.#streaks.set(host, 'disabled')
  }
}
