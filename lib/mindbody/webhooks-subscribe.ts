import { encryptSecret } from "@/lib/crypto/secrets";
import { getSupabase } from "@/lib/db/client";
import {
  getMindbodyDeveloperApiKey,
  MINDBODY_WEBHOOKS_API,
} from "@/lib/mindbody/config";
import {
  isMindbodySiteLockedDown,
  webhookEventIdsForSite,
} from "@/lib/mindbody/lockdown";
import { getAppUrl } from "@/lib/utils";

interface SubscriptionResponse {
  id?: string;
  subscriptionId?: string;
  SubscriptionId?: string;
  messageSignatureKey?: string;
  MessageSignatureKey?: string;
  status?: string;
  Status?: string;
  webhookUrl?: string;
  eventIds?: string[];
  referenceId?: string;
}

interface SubscriptionListResponse {
  items?: SubscriptionResponse[];
}

function subscriptionIdFrom(data: SubscriptionResponse): string {
  const id = data.SubscriptionId ?? data.subscriptionId ?? data.id;
  if (!id) {
    throw new Error("Mindbody subscription response missing id");
  }
  return id;
}

function messageSignatureKeyFrom(data: SubscriptionResponse): string | undefined {
  return data.MessageSignatureKey ?? data.messageSignatureKey;
}

function referenceIdFor(tenantId: string): string {
  return `tenant-${tenantId}`;
}

function eventIdsMatch(
  actual: string[] | undefined,
  expected: readonly string[]
): boolean {
  const a = [...(actual ?? [])].sort();
  const b = [...expected].sort();
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

async function remoteSubscriptionMatches(
  subscriptionId: string,
  apiKey: string,
  webhookUrl: string,
  eventIds: readonly string[]
): Promise<boolean> {
  const res = await fetch(
    `${MINDBODY_WEBHOOKS_API}/subscriptions/${subscriptionId}`,
    { headers: { "API-Key": apiKey } }
  );
  if (!res.ok) return false;

  const data = (await res.json()) as SubscriptionResponse;
  const status = data.Status ?? data.status;
  const remoteUrl = data.webhookUrl;
  return (
    status === "Active" &&
    (!remoteUrl || remoteUrl === webhookUrl) &&
    eventIdsMatch(data.eventIds, eventIds)
  );
}

function productionWebhookUrl(siteId: number): string {
  const webhookUrl = `${getAppUrl()}/api/webhooks/mindbody`;
  if (
    isMindbodySiteLockedDown(siteId) &&
    (webhookUrl.includes("localhost") || webhookUrl.includes("127.0.0.1"))
  ) {
    throw new Error(
      "Refusing to subscribe a locked Mindbody site to a localhost webhook URL"
    );
  }
  return webhookUrl;
}

async function listRemoteSubscriptions(
  apiKey: string
): Promise<SubscriptionResponse[]> {
  const res = await fetch(`${MINDBODY_WEBHOOKS_API}/subscriptions`, {
    headers: { "API-Key": apiKey },
  });
  if (!res.ok) return [];

  const data = (await res.json()) as SubscriptionListResponse;
  return data.items ?? [];
}

async function deleteRemoteSubscription(
  subscriptionId: string,
  apiKey: string
): Promise<void> {
  await fetch(`${MINDBODY_WEBHOOKS_API}/subscriptions/${subscriptionId}`, {
    method: "DELETE",
    headers: { "API-Key": apiKey },
  });
}

async function deleteRemoteSubscriptionsForTenant(
  tenantId: string,
  apiKey: string,
  exceptSubscriptionId?: string
): Promise<void> {
  const referenceId = referenceIdFor(tenantId);
  const remoteItems = await listRemoteSubscriptions(apiKey);

  for (const item of remoteItems) {
    if (item.referenceId !== referenceId) continue;

    const subscriptionId = subscriptionIdFrom(item);
    if (exceptSubscriptionId && subscriptionId === exceptSubscriptionId) {
      continue;
    }

    await deleteRemoteSubscription(subscriptionId, apiKey);
  }
}

/** Data deletion: stop Mindbody sending webhooks for this tenant. */
export async function removeMindbodyWebhookSubscriptions(
  tenantId: string
): Promise<void> {
  await deleteRemoteSubscriptionsForTenant(tenantId, getMindbodyDeveloperApiKey());
}

export async function getMindbodyWebhookSubscriptionStatus(
  tenantId: string
): Promise<{
  configured: boolean;
  status?: string;
  subscriptionId?: string;
  webhookUrl?: string;
}> {
  const { data: existing } = await getSupabase()
    .from("mindbody_webhook_subscriptions")
    .select("subscription_id, status, webhook_url")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!existing?.subscription_id) {
    return { configured: false };
  }

  return {
    configured: true,
    status: existing.status,
    subscriptionId: existing.subscription_id,
    webhookUrl: existing.webhook_url,
  };
}

export async function ensureMindbodyWebhookSubscription(
  tenantId: string,
  siteId: number
): Promise<void> {
  const webhookUrl = productionWebhookUrl(siteId);
  const eventIds = webhookEventIdsForSite(siteId);
  const apiKey = getMindbodyDeveloperApiKey();

  const { data: existing } = await getSupabase()
    .from("mindbody_webhook_subscriptions")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (existing?.status === "active" && existing.subscription_id) {
    const matches = await remoteSubscriptionMatches(
      existing.subscription_id,
      apiKey,
      webhookUrl,
      eventIds
    );
    if (matches && eventIdsMatch(existing.event_ids ?? [], eventIds)) {
      return;
    }
  }

  await deleteRemoteSubscriptionsForTenant(tenantId, apiKey);

  const createRes = await fetch(`${MINDBODY_WEBHOOKS_API}/subscriptions`, {
    method: "POST",
    headers: {
      "API-Key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      eventIds: [...eventIds],
      eventSchemaVersion: 1,
      referenceId: referenceIdFor(tenantId),
      webhookUrl,
    }),
  });

  if (!createRes.ok) {
    throw new Error(
      `Mindbody subscription create failed: ${await createRes.text()}`
    );
  }

  const sub = (await createRes.json()) as SubscriptionResponse;
  const subscriptionId = subscriptionIdFrom(sub);

  const patchRes = await fetch(
    `${MINDBODY_WEBHOOKS_API}/subscriptions/${subscriptionId}`,
    {
      method: "PATCH",
      headers: {
        "API-Key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        Status: "Active",
        webhookUrl,
        eventIds: [...eventIds],
      }),
    }
  );

  if (!patchRes.ok) {
    throw new Error(
      `Mindbody subscription activate failed: ${await patchRes.text()}`
    );
  }

  const activated = (await patchRes.json()) as SubscriptionResponse;
  const sigKey =
    messageSignatureKeyFrom(activated) ?? messageSignatureKeyFrom(sub);
  if (!sigKey) {
    throw new Error("Mindbody subscription response missing message signature key");
  }

  await deleteRemoteSubscriptionsForTenant(tenantId, apiKey, subscriptionId);

  await getSupabase().from("mindbody_webhook_subscriptions").upsert(
    {
      tenant_id: tenantId,
      subscription_id: subscriptionId,
      message_signature_key_encrypted: encryptSecret(sigKey),
      webhook_url: webhookUrl,
      event_ids: [...eventIds],
      status: "active",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id" }
  );
}
