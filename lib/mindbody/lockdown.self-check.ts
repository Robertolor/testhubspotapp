import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  isAllowlistedMindbodyClient,
  isMindbodySiteLockedDown,
  parseLockdownClientIds,
  parseLockdownSiteIds,
  shouldCaptureMindbodyWebhook,
  webhookEventIdsForSite,
} from "./lockdown";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const source = readFileSync(join(process.cwd(), "lib/mindbody/lockdown.ts"), "utf8");
assert(
  !source.includes("5721493"),
  "lockdown.ts must not hardcode a Mindbody site id"
);
assert(
  !source.includes("100006512"),
  "lockdown.ts must not hardcode a Mindbody client id"
);
assert(
  !source.includes("4a4c580e"),
  "lockdown.ts must not hardcode a HubSpot tenant id"
);
assert(
  !source.includes("244359900"),
  "lockdown.ts must not hardcode a HubSpot portal id"
);
assert(
  source.includes("MINDBODY_LOCKDOWN_SITE_IDS"),
  "lockdown site ids must come from env"
);
assert(
  source.includes("MINDBODY_LOCKDOWN_CLIENT_IDS"),
  "lockdown client ids must come from env"
);

const savedSites = process.env.MINDBODY_LOCKDOWN_SITE_IDS;
const savedClients = process.env.MINDBODY_LOCKDOWN_CLIENT_IDS;

try {
  delete process.env.MINDBODY_LOCKDOWN_SITE_IDS;
  delete process.env.MINDBODY_LOCKDOWN_CLIENT_IDS;
  assert(parseLockdownSiteIds().length === 0, "empty env must unlock all sites");
  assert(!isMindbodySiteLockedDown(5721493), "unset lockdown must not lock a site");
  assert(
    isAllowlistedMindbodyClient(5721493, "any"),
    "unlocked sites must allow any client"
  );

  process.env.MINDBODY_LOCKDOWN_SITE_IDS = "5721493, 99";
  process.env.MINDBODY_LOCKDOWN_CLIENT_IDS = "100006512";
  assert(parseLockdownSiteIds().includes(5721493), "csv site ids must parse");
  assert(parseLockdownClientIds().includes("100006512"), "csv client ids must parse");
  assert(isMindbodySiteLockedDown(5721493), "listed site must be locked");
  assert(!isMindbodySiteLockedDown(1), "unlisted site must not be locked");
  assert(
    isAllowlistedMindbodyClient(5721493, "100006512"),
    "allowlisted client must pass"
  );
  assert(
    !isAllowlistedMindbodyClient(5721493, "999"),
    "non-allowlisted client must fail on a locked site"
  );
  assert(
    webhookEventIdsForSite(5721493).join(",") === "client.updated",
    "locked sites subscribe to client.updated only"
  );
  assert(
    shouldCaptureMindbodyWebhook(5721493, {
      eventId: "client.updated",
      eventData: { clientId: "100006512" },
    }),
    "allowlisted client.updated must capture"
  );
  assert(
    !shouldCaptureMindbodyWebhook(5721493, {
      eventId: "client.created",
      eventData: { clientId: "100006512" },
    }),
    "locked sites must ignore non-updated events"
  );
} finally {
  if (savedSites === undefined) delete process.env.MINDBODY_LOCKDOWN_SITE_IDS;
  else process.env.MINDBODY_LOCKDOWN_SITE_IDS = savedSites;
  if (savedClients === undefined) delete process.env.MINDBODY_LOCKDOWN_CLIENT_IDS;
  else process.env.MINDBODY_LOCKDOWN_CLIENT_IDS = savedClients;
}

console.log("lockdown self-check passed");
