"use client";

import { useEffect, useMemo, useState } from "react";
import { requester } from "../lib/client";
import type { Account } from "../lib/client";
import { endSession, restoreSession } from "../lib/auth";
import { PublicEntry } from "../components/public-entry";
import { ChatWorkspace } from "../components/chat-workspace";
import { Owner } from "../components/owner";
import { Admin } from "../components/admin";

type SessionState = "checking" | "ready" | "unavailable";

export default function Page() {
  const [account, setAccount] = useState<Account | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>("checking");
  const [recheck, setRecheck] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const api = useMemo(() => requester(account?.token), [account?.token]);

  useEffect(() => {
    let active = true;
    let retryTimer: number | undefined;

    async function checkSession(attempt = 0) {
      try {
        const profile = await restoreSession();
        if (active) {
          setAccount(profile);
          setSessionState("ready");
        }
      } catch {
        if (!active) return;
        if (attempt < 2) {
          retryTimer = window.setTimeout(() => void checkSession(attempt + 1), 700 * (attempt + 1));
        } else {
          setSessionState("unavailable");
        }
      }
    }

    void checkSession();
    return () => {
      active = false;
      window.clearTimeout(retryTimer);
    };
  }, [recheck]);

  async function signOut() {
    if (!account) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await endSession(account.token);
      setAccount(null);
    } catch (error) {
      setSignOutError((error as Error).message);
    } finally {
      setSigningOut(false);
    }
  }

  if (sessionState === "checking") return <main className="loading"><p role="status">Opening Doorline…</p></main>;
  if (sessionState === "unavailable") {
    return <main className="loading">
      <section className="panel" aria-labelledby="session-retry-heading">
        <h2 id="session-retry-heading">Couldn’t reconnect to Doorline</h2>
        <p role="status">Your sign-in is saved. Try again when the connection is available.</p>
        <button className="primary" onClick={() => {
          setSessionState("checking");
          setRecheck(current => current + 1);
        }}>Try again</button>
      </section>
    </main>;
  }
  if (!account) return <PublicEntry onSignIn={setAccount} />;


  const profile = { account, signingOut, onSignOut: () => void signOut(), error: signOutError };
  if (account.role === "customer") return <ChatWorkspace api={api} profile={profile} />;
  if (account.role === "owner") return <Owner api={api} profile={profile} />;
  return <Admin api={api} profile={profile} />;
}
