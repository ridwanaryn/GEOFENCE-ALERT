/**
 * Hourly API rate-limit guard + per-provider circuit breaker (5m -> 15m -> 30m).
 * Protects MAGMA Open API v2 / Public endpoints from exceeding hourly request quotas.
 */
export interface ProviderBreakerState {
  failures: number;
  openUntilMs: number;
}

const BACKOFF_STEPS_MS = [5 * 60_000, 15 * 60_000, 30 * 60_000];

export class RateLimitAndBreaker {
  private callTimestamps: number[] = [];
  private breakers = new Map<string, ProviderBreakerState>();

  constructor(private readonly maxCallsPerHour: number) {}

  private pruneOld(nowMs: number): void {
    const cutoff = nowMs - 3_600_000;
    while (this.callTimestamps.length > 0 && this.callTimestamps[0] <= cutoff) {
      this.callTimestamps.shift();
    }
  }

  canCall(provider: string, nowMs = Date.now()): { allowed: boolean; reason?: string } {
    this.pruneOld(nowMs);
    if (this.callTimestamps.length >= this.maxCallsPerHour) {
      return {
        allowed: false,
        reason: `Hourly quota reached (${this.callTimestamps.length}/${this.maxCallsPerHour})`,
      };
    }
    const breaker = this.breakers.get(provider);
    if (breaker && breaker.openUntilMs > nowMs) {
      return {
        allowed: false,
        reason: `Circuit open for ${provider} until ${new Date(breaker.openUntilMs).toISOString()}`,
      };
    }
    return { allowed: true };
  }

  recordCall(nowMs = Date.now()): void {
    this.pruneOld(nowMs);
    this.callTimestamps.push(nowMs);
  }

  recordSuccess(provider: string): void {
    this.breakers.delete(provider);
  }

  recordFailure(provider: string, nowMs = Date.now()): number {
    const curr = this.breakers.get(provider) ?? { failures: 0, openUntilMs: 0 };
    const failures = curr.failures + 1;
    const stepIdx = Math.min(failures - 1, BACKOFF_STEPS_MS.length - 1);
    const openUntilMs = nowMs + BACKOFF_STEPS_MS[stepIdx];
    this.breakers.set(provider, { failures, openUntilMs });
    return openUntilMs;
  }

  getQuotaStatus(nowMs = Date.now()): {
    callsLastHour: number;
    maxCallsPerHour: number;
    remainingCalls: number;
    openBreakers: string[];
  } {
    this.pruneOld(nowMs);
    const openBreakers: string[] = [];
    for (const [provider, st] of this.breakers.entries()) {
      if (st.openUntilMs > nowMs) openBreakers.push(provider);
    }
    return {
      callsLastHour: this.callTimestamps.length,
      maxCallsPerHour: this.maxCallsPerHour,
      remainingCalls: Math.max(0, this.maxCallsPerHour - this.callTimestamps.length),
      openBreakers,
    };
  }
}
