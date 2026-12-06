"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, AlertTriangle, MailX, ArrowLeft } from "lucide-react";
import { unsubscribeFromNewsletter } from "@/lib/newsletter";
import { classifyUnsubscribeResult, validateUnsubscribeEmail } from "@/lib/newsletterUnsubscribe.mjs";

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const rawEmail = searchParams.get("email");
  const [status, setStatus] = useState("loading"); // loading | unsubscribed | already_unsubscribed | invalid | error
  const [errorMessage, setErrorMessage] = useState("");
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    const check = validateUnsubscribeEmail(rawEmail);
    if (!check.valid) {
      setStatus("invalid");
      setErrorMessage(check.reason);
      return;
    }

    let active = true;
    setStatus("loading");
    setErrorMessage("");

    unsubscribeFromNewsletter(check.email)
      .then((data) => {
        if (!active) return;
        setStatus(classifyUnsubscribeResult(data));
      })
      .catch((err) => {
        if (!active) return;
        setStatus("error");
        setErrorMessage(err?.message || "Unable to process your unsubscribe request.");
      });

    return () => {
      active = false;
    };
  }, [rawEmail, retryTick]);

  return (
    <main className="nb-dark min-h-[70vh] bg-paper text-ink">
      <div className="nb-container flex flex-col items-center justify-center py-20">
        <div className="nb-card flex w-full max-w-[540px] flex-col gap-5 p-8 text-center">
          {status === "loading" && (
            <>
              <span className="nb-eyebrow mx-auto">
                <span className="nb-eyebrow-num">[NEWS]</span> Newsletter preferences
              </span>
              <h1 className="nb-h2 m-0">Updating your preference…</h1>
              <p className="m-0 text-ink-muted">Please wait while we process your unsubscribe request.</p>
            </>
          )}

          {(status === "unsubscribed" || status === "already_unsubscribed") && (
            <>
              <CheckCircle2 size={36} className="mx-auto text-emerald-400" aria-hidden="true" />
              <h1 className="nb-h2 m-0">
                {status === "already_unsubscribed" ? "Already unsubscribed" : "You have been unsubscribed"}
              </h1>
              <p className="m-0 text-ink-muted">
                {status === "already_unsubscribed"
                  ? "This email address is already opted out of NewtonBotics newsletter updates."
                  : "You will no longer receive NewtonBotics newsletter updates at this email address."}
              </p>
              <div className="pt-2">
                <Link href="/" className="nb-btn nb-btn-primary inline-flex items-center gap-2">
                  <ArrowLeft size={16} aria-hidden="true" /> Return to home
                </Link>
              </div>
            </>
          )}

          {status === "invalid" && (
            <>
              <MailX size={36} className="mx-auto text-amber-400" aria-hidden="true" />
              <h1 className="nb-h2 m-0">Invalid unsubscribe link</h1>
              <p className="m-0 text-ink-muted">{errorMessage}</p>
              <div className="pt-2">
                <Link href="/" className="nb-btn nb-btn-secondary inline-flex items-center gap-2">
                  <ArrowLeft size={16} aria-hidden="true" /> Return to home
                </Link>
              </div>
            </>
          )}

          {status === "error" && (
            <>
              <AlertTriangle size={36} className="mx-auto text-red-400" aria-hidden="true" />
              <h1 className="nb-h2 m-0">Unsubscribe failed</h1>
              <p className="m-0 text-ink-muted">{errorMessage}</p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRetryTick((n) => n + 1)}
                  className="nb-btn nb-btn-primary"
                >
                  Try again
                </button>
                <Link href="/" className="nb-btn nb-btn-secondary">
                  Return to home
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

export default function NewsletterUnsubscribePage() {
  return (
    <Suspense
      fallback={
        <main className="nb-dark min-h-[70vh] bg-paper text-ink">
          <div className="nb-container flex items-center justify-center py-20">
            <div className="nb-card w-full max-w-[540px] p-8 text-center text-ink-muted">
              Loading newsletter preferences…
            </div>
          </div>
        </main>
      }
    >
      <UnsubscribeContent />
    </Suspense>
  );
}
