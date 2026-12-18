import { useCallback, useEffect, useState } from "react";
import { date, type Requester } from "../lib/client";
import { ViewingCard, type ViewingDetails } from "./viewing-card";

export function BuyerViewings({ api }: { api: Requester }) {
  const [items, setItems] = useState<ViewingDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState<number | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const next = await api<ViewingDetails[]>("/bookings", undefined, "GET", signal);
      if (!signal?.aborted) setItems(next);
    } catch (reason) {
      if (!signal?.aborted) setError((reason as Error).message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  async function accept(item: ViewingDetails) {
    setAccepting(item.id);
    setError("");
    try {
      await api("/bookings/" + item.id + "/accept-proposal", {});
      setItems(current => current.map(booking => booking.id === item.id
        ? { ...booking, status: "confirmed", starts_at: booking.proposed_at ?? booking.starts_at, proposed_at: undefined }
        : booking));
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setAccepting(null);
    }
  }

  return <main className="workspace-content buyer-viewings">
    <header className="workspace-page-heading line">
      <div><h1>My viewings</h1><p>Track requested and confirmed visits in one place.</p></div>
      <button disabled={loading || accepting !== null} onClick={() => void reload()}>Refresh status</button>
    </header>
    {loading && <p className="viewing-progress" role="status"><span aria-hidden="true" />Checking your viewing status…</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {!loading && !error && items.length === 0 && <p className="panel">No viewing requests yet.</p>}
    {items.map(item => <ViewingCard key={item.id} viewing={item}>
      {item.status === "pending" && item.proposed_at && <button className="primary" disabled={loading || accepting !== null}
        onClick={() => void accept(item)}>{accepting === item.id ? "Confirming…" : "Accept " + date(item.proposed_at)}</button>}
    </ViewingCard>)}
  </main>;
}
