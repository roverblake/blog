"use client";

import { useActionState, useId } from "react";
import { subscribe, type SubscribeState } from "@/app/actions/subscribe";

/**
 * Subscribe form: just an email box and a button. There is one newsletter for
 * readers; behind the scenes they join both mailing lists, so every post that
 * is emailed (essays and letters alike) reaches them.
 */
export function SubscribeForm({
  buttonLabel = "Subscribe",
  compact = false,
  className = "",
}: {
  buttonLabel?: string;
  compact?: boolean;
  className?: string;
}) {
  const [state, action, pending] = useActionState<SubscribeState, FormData>(subscribe, { status: "idle" });
  const id = useId();

  if (state.status === "ok") {
    return (
      <p role="status" className={`text-[19px] leading-normal ${className}`}>
        {state.message ?? "Thank you."}
      </p>
    );
  }

  return (
    <form action={action} className={`flex flex-col gap-3.5 ${className}`}>
      <input type="hidden" name="lists" value="essays" />
      <input type="hidden" name="lists" value="parish" />
      {/* Honeypot for bots; hidden from people and screen readers. */}
      <div aria-hidden="true" className="hidden">
        <label>
          Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className={`inline-form ${compact ? "inline-form-sm" : ""}`}>
        <label htmlFor={`${id}-email`} className="sr-only">
          Email address
        </label>
        <input id={`${id}-email`} name="email" type="email" required autoComplete="email" placeholder="Your email address" />
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Sending…" : buttonLabel}
        </button>
      </div>
      {state.status === "error" && (
        <p role="alert" className="m-0 text-[16px] text-ink">
          {state.message}
        </p>
      )}
    </form>
  );
}
