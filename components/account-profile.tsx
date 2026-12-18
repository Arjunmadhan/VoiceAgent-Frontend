import { useEffect, useRef } from "react";
import type { Account } from "../lib/client";
import { DoorlineIcon } from "./doorline-icon";

export function AccountProfile({ account, initials, open, signingOut, error, onClose, onDismiss, onSignOut }: {
  account: Account; initials: string; open: boolean; signingOut: boolean; error: string; onClose: () => void; onDismiss: () => void; onSignOut: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const role = { customer: "Buyer", owner: "Property owner", admin: "Super admin" }[account.role];

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    if (!open && element?.open) element.close();
  }, [open]);

  return <dialog ref={dialog} className="workspace-dialog account-dialog" id="workspace-account-dialog"
    aria-labelledby="account-dialog-title" onClose={onDismiss} onCancel={event => {
      event.preventDefault();
      if (!signingOut) onClose();
    }}>
    <div className="account-dialog-content">
      <header className="account-dialog-heading">
        <h2 id="account-dialog-title">My account</h2>
        <button type="button" className="account-dialog-close subtle" aria-label="Close account" autoFocus
          disabled={signingOut} onClick={onClose}><DoorlineIcon name="close" /></button>
      </header>
      <div className="account-dialog-identity">
        <span className="workspace-account-initials" aria-hidden="true">{initials}</span>
        <div>
          <strong>{account.full_name?.trim() || "Unnamed account"}</strong>
          <p>{role}</p>
        </div>
      </div>
      <dl className="account-dialog-details">
        <div><dt>Mobile number</dt><dd>{account.phone}</dd></div>
        {account.email && <div><dt>Email address</dt><dd>{account.email}</dd></div>}
      </dl>
      {error && <p className="error" role="alert">{error}</p>}
      <footer className="account-dialog-footer">
        <button type="button" className="account-sign-out" disabled={signingOut} onClick={onSignOut}>
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </footer>
    </div>
  </dialog>;
}
