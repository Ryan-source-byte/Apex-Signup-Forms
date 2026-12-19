"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Copy, Link2, LoaderCircle, RefreshCw, Search, X } from "lucide-react";
import { DateTime } from "luxon";
import type { TeamEvent } from "@/lib/types";
import { invitePath } from "./api";
import s from "./admin.module.css";

export const localDate = (iso: string, zone: string, locale = "en-AU") =>
  DateTime.fromISO(iso, { zone }).setLocale(locale);

export const formatDate = (iso: string, zone: string) =>
  localDate(iso, zone).toFormat("d LLL yyyy · h:mm a");

export function Back({ href = "/admin", label }: { href?: string; label?: string }) {
  return <a className={s.back} href={href}><ArrowLeft size={16} aria-hidden />{label ?? "Events"}</a>;
}

export function State({ event }: { event: TeamEvent }) {
  return <span className={s.state} data-open={event.status === "open"}>
    {{ open: "Open", closed: "Closed", expired: "Ended" }[event.status]}
  </span>;
}

export function Loading() {
  return <div className={s.loading} role="status">
    <LoaderCircle size={20} className={s.spin} aria-hidden />Loading…
  </div>;
}

export function Problem({ text, retry, stale }: { text: string; retry: () => void; stale?: boolean }) {
  return <div className={s.problem} role="alert">
    <span>{text}{stale && " Showing the last available data."}</span>
    <button className={s.quiet} type="button" onClick={() => retry()}><RefreshCw aria-hidden size={15} />Retry</button>
  </div>;
}

export function SearchBox({ query, label, onChange }: { query: string; label: string; onChange: (value: string) => void }) {
  return <label className={s.search}>
    <Search size={16} aria-hidden />
    <input type="search" aria-label={label} placeholder={label} value={query} autoComplete="off" onChange={e => onChange(e.target.value)} />
  </label>;
}

export function Modal({ title, children, onDismiss, busy }: {
  title: string; children: ReactNode; onDismiss: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className={s.modal} ref={ref} aria-labelledby={heading} onCancel={e => {
      e.preventDefault();
      if (!busy) onDismiss();
    }}>
      <div className={s.modalHeader}>
        <h2 id={heading}>{title}</h2>
        <button type="button" className={s.icon} disabled={busy} onClick={onDismiss} aria-label="Close dialog"><X size={20} aria-hidden /></button>
      </div>
      {children}
    </dialog>
  );
}

export function CopyLink({ event, compact }: { event: TeamEvent; compact?: boolean }) {
  const copyLabel = event.form.kind === "event" ? "Copy RSVP link" : "Copy form link";
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    const url = new URL(invitePath(event.id), window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setManual(url);
    }
  }
  const Icon = copied ? Check : compact ? Link2 : Copy;
  return <>
    <button type="button" className={compact ? s.copySmall : s.primary} onClick={copy}
      aria-label={copied ? "Link copied" : copyLabel + " · " + event.title} title={copyLabel}>
      <Icon size={compact ? 18 : 16} aria-hidden />
      <span aria-live="polite">{copied ? "Copied" : compact ? "Copy link" : copyLabel}</span>
    </button>
    {manual && <Modal title={copyLabel} onDismiss={() => setManual("")}>
      <p className={s.hint}>Select and copy the link below. Your browser blocked automatic copying.</p>
      <input aria-label="Event link" className={s.control} readOnly value={manual} onFocus={e => e.target.select()} onClick={e => e.currentTarget.select()} />
    </Modal>}
  </>;
}
