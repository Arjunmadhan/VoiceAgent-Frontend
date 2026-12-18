"use client";

import { useEffect, useMemo, useState } from "react";
import { requester } from "../lib/client";
import type { Account } from "../lib/client";
import { endSession, restoreSession } from "../lib/auth";
import { SignInForm } from "../components/auth/sign-in-form";
import { ChatWorkspace } from "../components/chat-workspace";
import { Owner } from "../components/owner";
import { Admin } from "../components/admin";
import { DoorlineBrand } from "../components/doorline-brand";
import { AccountProfile } from "../components/account-profile";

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
  if (!account) return <SignInForm onSignIn={setAccount} />;


  return <div className={account.role === "customer" ? "shell buyer-shell" : "shell"}>
    <header className="top"><DoorlineBrand />
      <div className="top-right">{account.role === "admin" && <span>Super admin</span>}
        <AccountProfile account={account} signingOut={signingOut} onSignOut={() => void signOut()} /></div>
    </header>
    {signOutError && <p className="error" role="alert">{signOutError}</p>}
    {account.role === "customer" ? <ChatWorkspace api={api} phone={account.phone} /> : account.role === "owner" ? <Owner api={api} /> : <Admin api={api} />}
  </div>;
}
