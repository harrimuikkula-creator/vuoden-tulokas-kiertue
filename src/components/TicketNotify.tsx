"use client";

import { FormEvent, useId, useState } from "react";
import styles from "./TicketNotify.module.css";

type TicketNotifyProps = {
  showId: string;
  city: string;
  venue: string;
  date: string;
  notifyLabel: string;
  emailPlaceholder: string;
  submitLabel: string;
  successMessage: string;
  errorMessage: string;
};

type Status = "idle" | "open" | "loading" | "done" | "error";

export default function TicketNotify({
  showId,
  city,
  venue,
  date,
  notifyLabel,
  emailPlaceholder,
  submitLabel,
  successMessage,
  errorMessage,
}: TicketNotifyProps) {
  const fieldId = useId();
  const [status, setStatus] = useState<Status>("idle");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "loading") return;

    setStatus("loading");
    setError("");

    const payload = {
      email,
      showId,
      city,
      venue,
      date,
      website: (
        event.currentTarget.elements.namedItem("website") as HTMLInputElement
      )?.value,
    };

    const host = window.location.hostname;
    const local = host === "localhost" || host === "127.0.0.1";
    const endpoints = local
      ? ["/api/ticket-notify"]
      : [
          "/.netlify/functions/ticket-notify-subscribe",
          "/api/ticket-notify",
        ];

    try {
      let response: Response | null = null;
      for (const url of endpoints) {
        try {
          response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (response.ok || response.status === 400) break;
        } catch {
          response = null;
        }
      }

      if (!response || !response.ok) {
        const body = response
          ? ((await response.json().catch(() => ({})) as { error?: string }))
          : {};
        setError(body.error || errorMessage);
        setStatus("error");
        return;
      }

      setStatus("done");
      setEmail("");
    } catch {
      setError(errorMessage);
      setStatus("error");
    }
  }

  if (status === "done") {
    return <p className={styles.success}>{successMessage}</p>;
  }

  if (status === "idle") {
    return (
      <button
        type="button"
        className={styles.notifyBtn}
        onClick={() => setStatus("open")}
      >
        {notifyLabel}
      </button>
    );
  }

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <label className="sr-only" htmlFor={fieldId}>
        {emailPlaceholder}
      </label>
      <input
        id={fieldId}
        className={styles.email}
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        required
        placeholder={emailPlaceholder}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={status === "loading"}
      />
      {/* Honeypot */}
      <input
        className={styles.honeypot}
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />
      <button
        type="submit"
        className={styles.submit}
        disabled={status === "loading"}
      >
        {status === "loading" ? "…" : submitLabel}
      </button>
      {status === "error" && error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
