"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { ActionFeedback } from "@/components/ui/action-feedback";
import { Button } from "@/components/ui/button";

/** Each check costs Method Data about 2 Mindbody calls, so automatic checks are spaced out. */
const AUTO_CHECK_MIN_GAP_MS = 15_000;

interface Activation {
  activationCode: string;
  activationLink: string;
}

type Feedback = { type: "success" | "error"; text: string } | null;

async function postJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `Server error (${res.status})`);
  return json;
}

/**
 * Connect Mindbody through site activation: the studio enters its Site ID, the
 * owner approves MethodData in Mindbody, and we check. No API key or password.
 */
export function MindbodyActivation({
  tenantId,
  savedSiteId,
  awaitingApproval,
  onConnected,
  onCancel,
}: {
  tenantId: string;
  /** Site ID already saved, if any. */
  savedSiteId?: number;
  /** Activation was started earlier and the owner hasn't approved yet. */
  awaitingApproval: boolean;
  onConnected: () => Promise<void>;
  /** Shown when changing an existing connection. */
  onCancel?: () => void;
}) {
  const [siteId, setSiteId] = useState(savedSiteId ? String(savedSiteId) : "");
  const [step, setStep] = useState<"enter" | "approve">(
    awaitingApproval ? "approve" : "enter"
  );
  const [activation, setActivation] = useState<Activation | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [pending, setPending] = useState<"link" | "check" | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [copied, setCopied] = useState(false);
  const watchingReturn = useRef(false);
  const lastCheckAt = useRef(0);

  async function requestLink() {
    setPending("link");
    setFeedback(null);
    setWarning(null);
    try {
      const trimmed = siteId.trim();
      if (!/^-?\d+$/.test(trimmed) || Number(trimmed) === 0) {
        throw new Error("Enter your Mindbody Site ID (a number).");
      }
      const json = await postJson<{ activation: Activation | null; warning?: string }>(
        `/api/tenants/${tenantId}/mindbody/activation`,
        { siteId: Number(trimmed) }
      );
      setActivation(json.activation);
      setWarning(json.warning ?? null);
      setStep("approve");
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Something went wrong" });
    } finally {
      setPending(null);
    }
  }

  const checkConnection = useCallback(
    async (automatic: boolean) => {
      lastCheckAt.current = Date.now();
      setPending("check");
      if (!automatic) setFeedback(null);
      try {
        const json = await postJson<{ connected: boolean; message?: string; webhookWarning?: string }>(
          `/api/tenants/${tenantId}/mindbody/activation/check`
        );
        if (!json.connected) {
          setFeedback({
            type: "error",
            text: json.message ?? "MethodData isn't approved for this site yet.",
          });
          return;
        }
        watchingReturn.current = false;
        setFeedback({
          type: "success",
          text: json.webhookWarning
            ? `Connected to Mindbody. Live updates aren't set up yet: ${json.webhookWarning}`
            : "Connected to Mindbody.",
        });
        await onConnected();
      } catch (e) {
        setFeedback({ type: "error", text: e instanceof Error ? e.message : "Something went wrong" });
      } finally {
        setPending(null);
      }
    },
    [tenantId, onConnected]
  );

  // Mindbody's approval page doesn't send people back, so check when they return to this tab.
  useEffect(() => {
    function onReturn() {
      if (document.visibilityState !== "visible" || !watchingReturn.current) return;
      if (Date.now() - lastCheckAt.current < AUTO_CHECK_MIN_GAP_MS) return;
      void checkConnection(true);
    }
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [checkConnection]);

  function openApproval() {
    if (!activation) return;
    watchingReturn.current = true;
    window.open(activation.activationLink, "_blank", "noopener,noreferrer");
  }

  async function copyLink() {
    if (!activation) return;
    try {
      await navigator.clipboard.writeText(activation.activationLink);
      watchingReturn.current = true;
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback({ type: "error", text: "Couldn't copy. Select the link and copy it instead." });
    }
  }

  const busy = pending !== null;

  if (step === "enter") {
    return (
      <div className="mt-2">
        <p className="text-sm text-slate-600">
          Enter your Mindbody Site ID. You&apos;ll then approve MethodData in Mindbody, so
          there&apos;s no API key or password to share.
        </p>
        <label className="mt-4 block max-w-xs text-sm">
          <span className="font-medium text-slate-700">Site ID</span>
          <input
            type="text"
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !busy) void requestLink();
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400"
            placeholder="For example 123456"
          />
          <span className="mt-1 block text-xs text-slate-500">
            It&apos;s the number shown at the bottom of the page when you&apos;re logged in to
            Mindbody, sometimes called the Studio ID.
          </span>
        </label>
        {feedback ? (
          <ActionFeedback type={feedback.type} className="mt-3">
            {feedback.text}
          </ActionFeedback>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={requestLink} loading={pending === "link"} disabled={busy}>
            Continue
          </Button>
          {onCancel ? (
            <Button variant="secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2">
      <p className="text-sm text-slate-600">
        Site {siteId}. The studio owner approves MethodData in Mindbody, using the owner
        account.
      </p>

      {activation ? (
        <ol className="mt-4 space-y-4 text-sm text-slate-700">
          <li>
            <p className="font-medium text-slate-900">1. Approve in Mindbody</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Button onClick={openApproval} disabled={busy}>
                <ExternalLink className="h-4 w-4" aria-hidden />
                Approve in Mindbody
              </Button>
              <Button variant="secondary" onClick={copyLink} disabled={busy}>
                {copied ? (
                  <Check className="h-4 w-4" aria-hidden />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden />
                )}
                {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Not the owner? Copy the link and send it to them.
            </p>
          </li>
          <li>
            <p className="font-medium text-slate-900">Or enter this code in Mindbody</p>
            <p className="mt-1">
              <code className="rounded bg-slate-100 px-2 py-1 font-mono text-slate-900">
                {activation.activationCode}
              </code>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              In Mindbody: Manager Tools → Mindbody Add Ons → API Integrations.
            </p>
          </li>
          <li>
            <p className="font-medium text-slate-900">2. Come back here</p>
            <p className="mt-1 text-xs text-slate-500">
              We check automatically when you return to this tab.
            </p>
          </li>
        </ol>
      ) : (
        <div className="mt-3 space-y-2 text-sm text-slate-700">
          {warning ? <ActionFeedback type="error">{warning}</ActionFeedback> : null}
          <p>
            {warning
              ? "If the owner has already approved MethodData for this site, check the connection."
              : "Get the approval link again to send it to the owner, or check the connection if they've already approved."}
          </p>
        </div>
      )}

      {feedback ? (
        <ActionFeedback type={feedback.type} className="mt-3">
          {feedback.text}
        </ActionFeedback>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          variant={activation ? "secondary" : "primary"}
          onClick={() => checkConnection(false)}
          loading={pending === "check"}
          disabled={busy}
        >
          Check connection
        </Button>
        {!activation ? (
          <Button
            variant="secondary"
            onClick={requestLink}
            loading={pending === "link"}
            disabled={busy}
          >
            Get approval link again
          </Button>
        ) : null}
        <Button
          variant="ghost"
          onClick={() => {
            watchingReturn.current = false;
            setFeedback(null);
            setStep("enter");
          }}
          disabled={busy}
        >
          Change Site ID
        </Button>
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}
