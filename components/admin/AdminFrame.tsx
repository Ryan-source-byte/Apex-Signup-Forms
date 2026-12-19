"use client";

import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LockKeyhole, LogOut } from "lucide-react";
import { TeamMark } from "@/components/TeamMark";
import type { AdminSession } from "@/lib/types";
import { message, useRemote } from "./api";
import { Loading, Problem } from "./UI";
import s from "./admin.module.css";

const SessionContext = createContext<AdminSession | null>(null);
export function useAdmin() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("Sign in to manage events.");
  return session;
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }),
      }).catch(() => { throw new Error("Unable to connect. Check your connection and try again."); });
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error || "Sign-in failed. Please try again.");
      }
      onDone();
    } catch (reason) {
      setError(message(reason));
      setBusy(false);
    }
  }
  return <main className={s.login}>
    <form className={s.loginBox} onSubmit={submit}>
      <div className={s.loginBrand}>
        <TeamMark className={s.loginSymbol} />
        <span className={s.private}><LockKeyhole size={14} aria-hidden /> Admin</span>
      </div>
      <div className={s.loginTitle}>
        <div>
          <h1>Manage events</h1>
          <p>Enter the administrator password to create forms and view responses.</p>
        </div>
      </div>
      <label className={s.field}>Password
        <input className={s.control} name="password" type="password" autoComplete="current-password" required autoFocus />
      </label>
      {error && <p className={s.error} role="alert">{error}</p>}
      <button type="submit" className={s.primary} disabled={busy} style={{ marginTop: 18 }}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className={s.loginHelp}>Joining an event? <a href="/">Open your invitation</a></p>
    </form>
  </main>;
}

async function signOut() {
  await fetch("/api/admin/logout", { method: "POST" }).catch(() => undefined);
  window.location.replace("/admin");
}

export function AdminFrame({ children }: { children: ReactNode }) {
  const { data, problem, refresh, authStatus } = useRemote<AdminSession>("/session");
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  return (
    <div className={s.admin}>
      {authStatus ? <SignIn onDone={refresh} /> : !data ?
        <main className={s.main}>{problem ? <Problem text={problem} retry={refresh} /> : <Loading />}</main>
        : <>
          <header className={s.header}>
            <div className={s.headerInner}>
              <a href="/admin" aria-label="Team C events home" className={s.brand}>
                <TeamMark className={s.symbol} />
              </a>
              <div className={s.account}>
                <span className={s.email}>Organiser</span>
                <button type="button" className={s.quiet} onClick={signOut}><LogOut aria-hidden size={16} />Sign out</button>
              </div>
            </div>
          </header>
          <main className={s.main}>
            <SessionContext.Provider value={data}>{children}</SessionContext.Provider>
          </main>
        </>}
    </div>
  );
}
