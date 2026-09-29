import { RATE_LIMITS, isRateLimited } from "./rate-limit";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

assert(!isRateLimited("self-check", 3, 60_000), "first request is allowed");
assert(!isRateLimited("self-check", 3, 60_000), "second request is allowed");
assert(!isRateLimited("self-check", 3, 60_000), "third request is allowed");
assert(isRateLimited("self-check", 3, 60_000), "fourth request is limited");
assert(
  !isRateLimited("self-check-other", 3, 60_000),
  "a different key has its own bucket"
);
assert(
  RATE_LIMITS.webhook.limit > RATE_LIMITS.tenantApi.limit,
  "webhooks allow vendor bursts above tenant API traffic"
);

console.log("rate-limit self-check passed");
