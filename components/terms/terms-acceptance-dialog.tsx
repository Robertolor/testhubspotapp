"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ActionFeedback } from "@/components/ui/action-feedback";
import { Button } from "@/components/ui/button";
import type { TermsAcceptanceInput } from "@/lib/terms/acceptance";
import {
  buildAcceptanceWording,
  type CheckoutOfferTerms,
} from "@/lib/terms/wording";
import { cn } from "@/lib/utils";

/** The Terms as rendered on the server, with the version and hash it was rendered from. */
export interface TermsDialogTerms {
  versionId: string;
  versionLine: string;
  sha256: string;
  /** <TermsContent headingLevel={3} linksInNewTab />, the same text as /terms. */
  content: React.ReactNode;
}

export interface TermsDialogOffer {
  offer: CheckoutOfferTerms;
  /** YYYY-MM-DD, worked out in the browser when the dialog opened; null without a trial. */
  trialEndDate: string | null;
  /** Changes on every opening, so the boxes always start unticked. */
  openId: number;
}

const linkClass = "font-medium text-brand-link hover:underline";

/**
 * The Terms pop-up before checkout (docs/tasks/billing-terms-acceptance.md,
 * decisions 1-3): a short summary, the full Terms in a scroll area, two
 * unticked boxes and "Agree and continue to checkout", which only calls
 * onAccept once both boxes are ticked. Escape, Cancel and the browser's Back
 * button close it without accepting.
 */
export function TermsAcceptanceDialog({
  current,
  terms,
  studioName,
  pending,
  error,
  onAccept,
  onClose,
}: {
  /** null while closed. */
  current: TermsDialogOffer | null;
  terms: TermsDialogTerms;
  studioName: string | null;
  pending: boolean;
  error: string | null;
  onAccept: (acceptance: TermsAcceptanceInput) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = current !== null;
  const titleId = useId();
  const introId = useId();
  const requestClose = useEffectEvent(() => onClose());

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Start screen readers and keyboard users at the top, not on a link.
      dialog.querySelector<HTMLElement>("[data-dialog-start]")?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Back closes the dialog: it gets its own history entry while open.
  useEffect(() => {
    if (!open) return;
    window.history.pushState(null, "", window.location.href);
    let closedByBack = false;
    const onPopState = () => {
      closedByBack = true;
      requestClose();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (!closedByBack) window.history.back();
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={introId}
      onCancel={(event) => {
        // Escape: let it close unless we're already on the way to Stripe.
        if (pending) event.preventDefault();
      }}
      onClose={() => {
        if (open) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto overscroll-contain rounded-md border border-brand-border bg-white p-0 text-brand-ink shadow-xl backdrop:bg-black/50"
    >
      {current ? (
        <TermsDialogBody
          key={current.openId}
          current={current}
          terms={terms}
          studioName={studioName}
          pending={pending}
          error={error}
          titleId={titleId}
          introId={introId}
          onAccept={onAccept}
          onCancel={onClose}
        />
      ) : null}
    </dialog>
  );
}

function TermsDialogBody({
  current,
  terms,
  studioName,
  pending,
  error,
  titleId,
  introId,
  onAccept,
  onCancel,
}: {
  current: TermsDialogOffer;
  terms: TermsDialogTerms;
  studioName: string | null;
  pending: boolean;
  error: string | null;
  titleId: string;
  introId: string;
  onAccept: (acceptance: TermsAcceptanceInput) => void;
  onCancel: () => void;
}) {
  const [termsChecked, setTermsChecked] = useState(false);
  const [billingChecked, setBillingChecked] = useState(false);
  const [reachedEnd, setReachedEnd] = useState(false);
  const [triedEarly, setTriedEarly] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const termsBoxRef = useRef<HTMLInputElement>(null);
  const billingBoxRef = useRef<HTMLInputElement>(null);
  const statusId = useId();

  const { offer, trialEndDate } = current;
  const wording = buildAcceptanceWording({ studioName, offer, trialEndDate });
  const ready = termsChecked && billingChecked;

  // reached_end: the end marker has been visible, by scrolling or because the
  // text fits. Recorded only; nothing waits for it. Once reached, it stays.
  useEffect(() => {
    const marker = endRef.current;
    if (!marker || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setReachedEnd(true);
        observer.disconnect();
      }
    });
    observer.observe(marker);
    return () => observer.disconnect();
  }, []);

  function accept() {
    if (pending) return;
    if (!ready) {
      setTriedEarly(true);
      (termsChecked ? billingBoxRef : termsBoxRef).current?.focus();
      return;
    }
    onAccept({
      termsVersionId: terms.versionId,
      termsSha256: terms.sha256,
      termsChecked,
      billingChecked,
      reachedEnd,
      trialEndDate: offer.trialDays ? trialEndDate : null,
      wording,
    });
  }

  return (
    <div className="space-y-5 p-5 sm:p-6">
      <header className="space-y-1">
        <h2
          id={titleId}
          tabIndex={-1}
          data-dialog-start
          className="text-lg font-semibold text-brand-ink focus:outline-none"
        >
          Terms and Conditions
        </h2>
        <p className="text-sm text-slate-500">{terms.versionLine}</p>
      </header>

      <div id={introId} className="space-y-2 text-sm text-slate-700">
        <p>Before checkout, review the Terms below. In short:</p>
        <ul className="list-disc space-y-1 pl-5">
          {wording.summary.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <div
        role="region"
        aria-label="Terms and Conditions, full text"
        tabIndex={0}
        // relative: the links' sr-only hints are absolutely positioned and must
        // stay inside this box, or they stretch the dialog's scroll height.
        // On short screens (phones sideways, 400% zoom) the whole dialog scrolls instead.
        className="relative max-h-[40vh] min-h-32 overflow-y-auto overscroll-contain rounded-md border border-brand-border bg-slate-50 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent [@media(max-height:500px)]:max-h-none [@media(max-height:500px)]:min-h-0 [@media(max-height:500px)]:overflow-visible"
      >
        <div className="space-y-6 text-sm text-slate-700">{terms.content}</div>
        <div ref={endRef} aria-hidden className="h-px" />
      </div>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <a
          href="/terms"
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
        >
          Open the Terms to print
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        <a href="/terms/download" download className={linkClass}>
          Download a copy (.txt)
        </a>
        <a
          href="/dpa"
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
        >
          Read the DPA
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>

      <fieldset className="space-y-3">
        <legend className="sr-only">Your agreement</legend>
        <label className="flex items-start gap-3 text-sm text-slate-800">
          <input
            ref={termsBoxRef}
            type="checkbox"
            checked={termsChecked}
            disabled={pending}
            onChange={(event) => setTermsChecked(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-brand-accent"
          />
          <span>{wording.termsCheckbox}</span>
        </label>
        <label className="flex items-start gap-3 text-sm text-slate-800">
          <input
            ref={billingBoxRef}
            type="checkbox"
            checked={billingChecked}
            disabled={pending}
            onChange={(event) => setBillingChecked(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-brand-accent"
          />
          <span>{wording.billingCheckbox}</span>
        </label>
      </fieldset>

      {error ? <ActionFeedback type="error">{error}</ActionFeedback> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p
          id={statusId}
          aria-live="polite"
          className={cn(
            "text-sm",
            triedEarly && !ready ? "font-medium text-red-700" : "text-slate-600"
          )}
        >
          {ready
            ? "Both boxes are ticked. You can continue to checkout."
            : "To continue, tick both boxes."}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            aria-disabled={!ready}
            aria-describedby={statusId}
            loading={pending}
            onClick={accept}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:bg-brand-accent"
          >
            {wording.button}
          </Button>
        </div>
      </div>
    </div>
  );
}
