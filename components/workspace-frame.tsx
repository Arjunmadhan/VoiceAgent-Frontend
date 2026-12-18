import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Account } from "../lib/client";
import { AccountProfile } from "./account-profile";
import { DoorlineBrand } from "./doorline-brand";
import { DoorlineIcon } from "./doorline-icon";

export type WorkspaceProfile = {
  account: Account;
  signingOut: boolean;
  onSignOut: () => void;
  error: string;
};

export function WorkspaceFrame({ profile, title, navigation, children }: {
  profile: WorkspaceProfile; title: string; navigation: ReactNode; children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const buyer = profile.account.role === "customer";
  const accountName = profile.account.full_name?.trim() || "My account";
  const initials = accountName.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toUpperCase();
  const role = { customer: "Buyer", owner: "Property owner", admin: "Super admin" }[profile.account.role];

  useEffect(() => {
    if (!menuOpen) return;
    closeButton.current?.focus();
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [menuOpen]);

  return <div className={"workspace-frame" + (buyer ? " buyer-shell" : profile.account.role === "owner" ? " owner-workspace" : " admin-workspace") + (menuOpen ? " workspace-nav-open" : "")}>
    {menuOpen && <button type="button" className="workspace-scrim" aria-label="Close navigation" tabIndex={-1}
      onClick={() => { setMenuOpen(false); trigger.current?.focus(); }} />}
    <aside id="workspace-navigation" className="workspace-sidebar" aria-label="Workspace navigation"
      onClick={event => {
        if (event.target instanceof Element && event.target.closest("[data-workspace-nav]")) setMenuOpen(false);
      }}>
      <div className="workspace-sidebar-header">
        <DoorlineBrand light={!buyer} />
        <button ref={closeButton} type="button" className="workspace-close subtle" aria-label="Close workspace navigation"
          onClick={() => { setMenuOpen(false); trigger.current?.focus(); }}>×</button>
      </div>
      <div className="workspace-sidebar-content">{navigation}</div>
      <div className="workspace-sidebar-footer">
        <button type="button" className="workspace-sidebar-account" aria-label="My account" aria-haspopup="dialog"
          aria-controls="workspace-account-dialog" onClick={event => {
            accountTrigger.current = event.currentTarget;
            setMenuOpen(false);
            setAccountOpen(true);
          }}>
          <span className="workspace-account-initials" aria-hidden="true">{initials}</span>
          <span className="workspace-account-copy"><strong>{accountName}</strong><small>My account</small></span>
          <DoorlineIcon name="chevronRight" />
        </button>
      </div>
    </aside>
    <div className="workspace-body">
      <header className="top workspace-top">
        <div className="workspace-path">
          <button ref={trigger} type="button" className="workspace-menu subtle" aria-label="Open workspace navigation"
            aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(true)}>
            <svg className="doorline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <strong title={title}>{title}</strong>
        </div>
        <div className="top-right">
          {!buyer && <span className="tag">{role}</span>}
          <button type="button" className="workspace-account-trigger" aria-label="My account" aria-haspopup="dialog"
            aria-controls="workspace-account-dialog" onClick={event => {
              accountTrigger.current = event.currentTarget;
              setAccountOpen(true);
            }}>
            {!buyer && <span className="workspace-account-initials" aria-hidden="true">{initials}</span>}
            <span className="profile-label">My account</span>
          </button>
        </div>
      </header>
      {profile.error && !accountOpen && <p className="workspace-session-error error" role="alert">{profile.error}</p>}
      {children}
      <AccountProfile account={profile.account} initials={initials} open={accountOpen} signingOut={profile.signingOut}
        error={profile.error} onClose={() => setAccountOpen(false)} onSignOut={profile.onSignOut}
        onDismiss={() => {
          const previousTrigger = accountTrigger.current;
          if (previousTrigger?.getClientRects().length) previousTrigger.focus();
          else trigger.current?.focus();
        }} />
    </div>
  </div>;
}
