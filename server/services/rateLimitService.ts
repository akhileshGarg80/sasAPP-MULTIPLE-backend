interface WindowBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, WindowBucket>();
const loginFailures = new Map<string, { attempts: number; lockedUntil: number }>();

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export function checkSlidingRateLimit(key: string, maxRequests: number, windowMs: number) {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const next: WindowBucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, next);
    return { allowed: true, remaining: maxRequests - 1, resetAt: next.resetAt };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return { allowed: true, remaining: maxRequests - existing.count, resetAt: existing.resetAt };
}

export function checkBruteForceLockout(identifier: string): { locked: boolean; retryAfterSeconds: number } {
  const entry = loginFailures.get(identifier.toLowerCase());
  if (!entry) return { locked: false, retryAfterSeconds: 0 };
  if (entry.lockedUntil > Date.now()) {
    return {
      locked: true,
      retryAfterSeconds: Math.ceil((entry.lockedUntil - Date.now()) / 1000),
    };
  }
  return { locked: false, retryAfterSeconds: 0 };
}

export function recordFailedLoginAttempt(identifier: string): { locked: boolean; attempts: number } {
  const key = identifier.toLowerCase();
  const existing = loginFailures.get(key) || { attempts: 0, lockedUntil: 0 };
  if (existing.lockedUntil > 0 && existing.lockedUntil <= Date.now()) {
    existing.attempts = 0;
    existing.lockedUntil = 0;
  }
  existing.attempts += 1;
  if (existing.attempts >= MAX_FAILED_ATTEMPTS) {
    existing.lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
  }
  loginFailures.set(key, existing);
  return {
    locked: existing.lockedUntil > Date.now(),
    attempts: existing.attempts,
  };
}

export function clearFailedLoginAttempts(identifier: string): void {
  loginFailures.delete(identifier.toLowerCase());
}
