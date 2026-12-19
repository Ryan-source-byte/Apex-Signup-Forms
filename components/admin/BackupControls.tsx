"use client";

import { useState, type ChangeEvent } from "react";
import { DatabaseBackup, Download, Upload } from "lucide-react";
import { message, request, response } from "./api";
import { Modal } from "./UI";
import s from "./admin.module.css";

const maxBytes = 16 * 1024 * 1024;

export function BackupControls({ empty, refresh }: { empty: boolean; refresh: () => Promise<void> }) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [success, setSuccess] = useState("");

  async function download() {
    if (busy) return;
    setBusy(true);
    setProblem("");
    setSuccess("");
    try {
      const res = await response("/backup");
      if (!res.headers.get("content-type")?.includes("application/json")) {
        throw new Error("Could not download a backup. Sign in and try again.");
      }
      const blob = await res.blob();
      if (blob.size > maxBytes) {
        setProblem("This backup exceeds the 16 MB limit for in-app restore. Keep the file for offline recovery.");
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "team-c-backup-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      setProblem(message(error));
    } finally {
      setBusy(false);
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!selected || !empty || busy) return;
    setSuccess("");
    setProblem("");
    if (!selected.size || selected.size > maxBytes) {
      setProblem("Choose a non-empty JSON backup up to 16 MB.");
      return;
    }
    setFile(selected);
  }

  async function restore() {
    if (!file || busy || !empty) return;
    setBusy(true);
    setProblem("");
    try {
      const data = JSON.parse(await file.text());
      const restored = await request<{events: number; registrations: number}>("/backup", "POST", data);
      setFile(undefined);
      const eventCount = restored.events + (restored.events === 1 ? " event" : " events");
      const responseCount = restored.registrations + (restored.registrations === 1 ? " response" : " responses");
      setSuccess("Restored " + eventCount + " and " + responseCount + ", including withdrawn responses.");
      await refresh();
    } catch (error) {
      setProblem(error instanceof SyntaxError ? "This file is not a valid JSON backup." : message(error));
    } finally {
      setBusy(false);
    }
  }

  return <details className={s.backups}>
    <summary><DatabaseBackup size={16} aria-hidden /> Backups</summary>
    <p>Download all events and responses as JSON. Keep this file private. It contains team members’ contact details.</p>
    <div className={s.backupTools}>
      <button type="button" className={s.secondary} disabled={busy} onClick={download}>
        <Download size={15} aria-hidden /> Download backup
      </button>
      {empty && <label className={s.upload}>
        <input type="file" accept=".json,application/json" onChange={choose} disabled={busy} aria-label="Restore backup" />
        <span className={s.secondary}><Upload size={15} aria-hidden /> Restore backup</span>
      </label>}
    </div>
    <p className={s.hint}>{empty
      ? "To restore, choose a Team C JSON backup up to 16 MB."
      : "Restoring a backup requires an empty event list."}</p>
    {success && <p role="status">{success}</p>}
    {!file && problem && <p className={s.error} role="alert">{problem}</p>}
    {file && <Modal title="Restore backup?" onDismiss={() => {setFile(undefined); setProblem("");}} busy={busy}>
      <p className={s.confirm}>Restore events and responses from <strong>{file.name}</strong>? This can bring back previously deleted events and reactivate their links. Only restore a trusted backup.</p>
      <p className={s.hint}>Confirmation cards from the original site will not grant access to restored records.</p>
      {!empty && <p role="alert" className={s.error}>The event list is no longer empty.</p>}
      {problem && <p className={s.error} role="alert">{problem}</p>}
      <div className={s.dialogActions}>
        <button type="button" className={s.secondary} disabled={busy} onClick={() => {setFile(undefined); setProblem("");}}>Cancel</button>
        <button type="button" className={s.primary} disabled={busy || !empty} onClick={restore}>{busy ? "Restoring…" : "Restore backup"}</button>
      </div>
    </Modal>}
  </details>;
}
