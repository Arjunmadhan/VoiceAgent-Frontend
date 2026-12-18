import type { ReactNode } from "react";
import { date } from "../lib/client";
import type { Booking } from "../lib/client";

export type ViewingDetails = Pick<Booking, "id" | "title" | "starts_at" | "status" | "proposed_at">;

function viewingStatus(viewing: ViewingDetails) {
  if (viewing.status === "pending" && viewing.proposed_at) {
    return {
      tone: "waiting", title: "Owner suggested a new time",
      detail: "Accept the new time to confirm your visit.",
    };
  }
  switch (viewing.status) {
    case "pending":
      return {
        tone: "waiting", title: "Request sent",
        detail: "The owner needs to approve this time before your visit is confirmed.",
      };
    case "confirmed":
      return {
        tone: "confirmed", title: "Viewing confirmed",
        detail: "The owner approved this time. Your visit is booked.",
      };
    case "declined":
      return {
        tone: "closed", title: "Request declined",
        detail: "The owner couldn’t approve this time. You can request a different slot.",
      };
    case "cancelled":
      return { tone: "closed", title: "Viewing cancelled", detail: "You can request another time." };
    default:
      return { tone: "closed", title: "Status unavailable", detail: "Refresh My viewings to check for an update." };
  }
}

export function ViewingCard({ viewing, children }: { viewing: ViewingDetails; children?: ReactNode }) {
  const state = viewingStatus(viewing);
  return <article className={"viewing-card viewing-" + state.tone}>
    <div className="viewing-card-heading">
      <span className="viewing-symbol" aria-hidden="true">{state.tone === "confirmed" ? "✓" : state.tone === "waiting" ? "◷" : "–"}</span>
      <div><h3>{state.title}</h3><p>{state.detail}</p></div>
    </div>
    <div className="viewing-card-property">
      <strong>{viewing.title}</strong>
      <p>{viewing.status === "pending" && viewing.proposed_at ? "Originally requested " : ""}{date(viewing.starts_at)}</p>
    </div>
    {children && <div className="viewing-card-actions">{children}</div>}
  </article>;
}
