"use client";

import { useCallback, useEffect, useRef, useState } from "react";

class MissingResource extends Error {}
class SessionError extends Error {
  constructor(readonly status: 401 | 403) { super("Your account cannot access this page."); }
}

type Method = "GET" | "POST" | "PUT" | "DELETE";

export function message(error: unknown): string {
  return error instanceof Error ? error.message : "The request could not be completed. Please try again.";
}

export const adminEvent = (id: string) => "/admin/events/" + encodeURIComponent(id);
export const eventPath = (id: string) => "/events/" + encodeURIComponent(id);
export const invitePath = (id: string) => "/e/" + encodeURIComponent(id);

export async function response(path: string, method: Method = "GET", data?: unknown, signal?: AbortSignal) {
  let res: Response;
  try {
    res = await fetch("/api/admin" + path, {
      method,
      cache: "no-store",
      signal,
      headers: method !== "GET" ? { "Content-Type": "application/json" } : undefined,
      body: data !== undefined ? JSON.stringify(data) : undefined,
    });
  } catch {
    throw new Error("Unable to connect. Check your connection and try again.");
  }
  if (res.status === 401 || res.status === 403) {
    if (path !== "/session") window.location.replace("/admin");
    throw new SessionError(res.status);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null) as { error?: string } | null;
    if (res.status === 404) throw new MissingResource(body?.error || "Event not found.");
    throw new Error(body?.error || "Please try again later.");
  }
  return res;
}

export async function request<T>(path: string, method: Method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await response(path, method, data, signal);
  return res.json();
}

// Only the newest request can replace displayed data after an edit or cancellation.
export function useRemote<T>(path: string, poll = false) {
  const [data, setData] = useState<T>();
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(true);
  const [authStatus, setAuthStatus] = useState<401 | 403>();
  const current = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    try {
      const next = await request<T>(path, "GET", undefined, controller.signal);
      if (!controller.signal.aborted) {
        setData(next);
        setAuthStatus(undefined);
        setProblem("");
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof MissingResource || error instanceof SessionError) setData(undefined);
        setAuthStatus(error instanceof SessionError ? error.status : undefined);
        setProblem(message(error));
      }
    } finally {
      if (!controller.signal.aborted) {
        current.current = null;
        setBusy(false);
      }
    }
  }, [path]);

  useEffect(() => {
    void refresh();
    function sync() {
      if (!document.hidden && !current.current) void refresh();
    }
    const timer = poll ? window.setInterval(sync, 15000) : undefined;
    if (poll) document.addEventListener("visibilitychange", sync);
    return () => {
      current.current?.abort();
      current.current = null;
      if (timer !== undefined) window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh, poll]);

  return { data, problem, refresh, busy, authStatus };
}
