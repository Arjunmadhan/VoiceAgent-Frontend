import { useEffect, useState } from "react";
import { useAction } from "../lib/use-action";
import { Listing, Requester } from "../lib/client";
import { AdminContent } from "./admin-content";
import { AdminUsage } from "./admin-usage";
import "./admin-workspace.css";

type Enquiry = { id: number; title: string; customer: string; question: string; resolved: boolean };
const modules = [
  { id: "usage", label: "AI usage", description: "Track provider calls, token usage, and estimated spend.", icon: "M4 19h16m-13-4v-4m5 4V6m5 9V9" },
  { id: "content", label: "Prompt & knowledge base", description: "Draft, test, and publish the content that guides the property assistant.", icon: "M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5" },
  { id: "enquiries", label: "Support enquiries", description: "Review questions and follow up with buyers.", icon: "M4 4h16v12H9l-5 4zM8 9h8m-8 3h5" },
  { id: "listings", label: "Property listings", description: "Review published and draft properties across Doorline.", icon: "m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7" },
] as const;

export function Admin({ api }: { api: Requester }) {
  const [tab, setTab] = useState<(typeof modules)[number]["id"]>("usage");
  const [properties, setProperties] = useState<Listing[]>([]);
  const [entries, setEntries] = useState<Enquiry[]>([]);
  const [suggestions, setSuggestions] = useState<Record<number, string>>({});
  const { error, setError, run, busy } = useAction();

  useEffect(() => {
    if (tab === "listings") api<Listing[]>("/admin/listings").then(setProperties).catch(reason => setError(reason.message));
    if (tab === "enquiries") api<Enquiry[]>("/admin/enquiries").then(setEntries).catch(reason => setError(reason.message));
  }, [api, tab, setError]);

  const active = modules.find(item => item.id === tab) ?? modules[0];

  return <div className="admin-workspace">
    <aside className="admin-sidebar">
      <div className="admin-nav">
        <h2>Administration</h2>
        <nav aria-label="Administrator modules">
          {modules.map(item => <button type="button" key={item.id}
            aria-current={tab === item.id ? "page" : undefined} onClick={() => {
              setError("");
              setTab(item.id);
              window.scrollTo({ top: 0 });
            }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
              strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
            {item.label}
          </button>)}
        </nav>
      </div>
    </aside>
    <main className="admin-main">
      <header className="admin-heading"><h1>{active.label}</h1><p>{active.description}</p></header>
      {error && <p className="error" role="alert">{error}</p>}
      {tab === "usage" && <AdminUsage api={api} />}
      {tab === "content" && <AdminContent api={api} />}
    {tab === "listings" && <section className="panel"><h2>Property listings</h2>
      {properties.length === 0 && <p>No properties published or drafted yet.</p>}
      {properties.map(item => <article className="request" key={item.id}><strong>{item.details.title}</strong>
        <p>{item.details.locality}, {item.details.city} · owner {item.owner}</p>
        <p>{item.published ? "Published" : "Draft"} · {item.viewers} unique viewers</p></article>)}
    </section>}
    {tab === "enquiries" && <section className="panel"><h2>Support enquiries</h2>{entries.length === 0 && <p>No enquiries yet.</p>}
      {entries.map(item => <article className="request" key={item.id}><strong>{item.title}</strong><p>{item.question}</p><p>{item.customer}</p>
        {item.resolved ? <span className="tag">Resolved</span> : <button disabled={busy} onClick={() => void run(async () => { await api("/admin/enquiries/" + item.id + "/resolve", {}); setEntries(await api<Enquiry[]>("/admin/enquiries")); })}>Mark resolved</button>}
        {!item.resolved && <button disabled={busy} onClick={() => void run(async () => {
          const result = await api<{ text: string }>("/admin/enquiries/" + item.id + "/suggestion", {});
          setSuggestions(current => ({ ...current, [item.id]: result.text }));
        })}>Suggest a follow-up</button>}
        {suggestions[item.id] && <p role="status">{suggestions[item.id]}</p>}</article>)}
    </section>}
    </main>
  </div>;
}
