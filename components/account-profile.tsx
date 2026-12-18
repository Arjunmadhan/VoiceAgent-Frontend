import { useEffect, useRef } from "react";
import type { Account } from "../lib/client";

export function AccountProfile({ account, signingOut, onSignOut }: {
  account: Account; signingOut: boolean; onSignOut: () => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const name = account.full_name?.trim();
  const initials = name?.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  const role = { customer: "Buyer", owner: "Property owner", admin: "Super admin" }[account.role];

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) {
        menu.current?.removeAttribute("open");
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  return <details ref={menu} className="account-profile" onKeyDown={event => {
    if (event.key !== "Escape" || !menu.current?.open) return;
    menu.current.open = false;
    menu.current.querySelector("summary")?.focus();
  }}>
    <summary aria-label="My account">
      <span className="profile-avatar" aria-hidden="true">{initials || "↗"}</span>
      <span className="profile-label">My account</span>
      <svg className="profile-chevron" aria-hidden="true" viewBox="0 0 16 16" fill="none"
        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="m4 6 4 4 4-4" />
      </svg>
    </summary>
    <section className="profile-panel" aria-label="Account details">
      <h2>{name || "My account"}</h2>
      <p className="profile-role">{role}</p>
      <dl>
        <div><dt>Mobile number</dt><dd>{account.phone}</dd></div>
        {account.email && <div><dt>Email</dt><dd>{account.email}</dd></div>}
      </dl>
      <button className="subtle" disabled={signingOut} onClick={onSignOut}>
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </section>
  </details>;
}
