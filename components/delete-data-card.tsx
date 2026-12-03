"use client";

import { useEffect, useState } from "react";
import { ActionFeedback } from "@/components/ui/action-feedback";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";

export function DeleteDataCard({ tenantId }: { tenantId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!confirming || pending) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setConfirming(false);
      setError(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirming, pending]);

  async function deleteData() {
    setError(null);
    setPending(true);
    try {
      const res = await fetch(`/api/tenants/${tenantId}/delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        redirect?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error ?? "Could not delete your data");
      }
      window.location.assign(json.redirect ?? "/?deleted=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete your data");
      setPending(false);
    }
  }

  return (
    <Card className="border-red-200">
      <CardTitle>Delete my data</CardTitle>
      <p className="mt-2 text-sm text-slate-600">
        Permanently remove everything this app stores for this HubSpot portal.
        Contacts, deals, and line items already in HubSpot stay where they are.
      </p>

      {confirming ? (
        <div
          role="dialog"
          aria-labelledby="delete-data-title"
          aria-describedby="delete-data-copy"
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-4"
        >
          <p id="delete-data-title" className="text-sm font-semibold text-red-900">
            Delete all of your data now?
          </p>
          <div id="delete-data-copy" className="mt-2 space-y-2 text-sm text-red-900">
            <p>This cannot be undone. We will:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Delete your Mindbody connection (Site ID, API key, and staff
                login), field mappings, settings, and sync history.
              </li>
              <li>Stop all syncing between Mindbody and HubSpot.</li>
              <li>
                Cancel your subscription immediately. Remaining trial or paid
                time ends today and is not refunded.
              </li>
            </ul>
            <p>
              Records already in HubSpot or Mindbody are not deleted. To use the
              app again you will need to install and set it up from the start.
            </p>
          </div>
          {error ? (
            <div className="mt-3">
              <ActionFeedback type="error">{error}</ActionFeedback>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setConfirming(false);
                setError(null);
              }}
            >
              Never mind
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={pending}
              disabled={pending}
              onClick={deleteData}
            >
              Yes, delete my data
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <Button
            type="button"
            variant="secondary"
            className="border-red-300 text-red-700 hover:bg-red-50"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            Delete my data
          </Button>
        </div>
      )}
    </Card>
  );
}
