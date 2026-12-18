import { WorkspaceFrame, type WorkspaceProfile } from "./workspace-frame";
import { useEffect, useRef, useState } from "react";
import { useAction } from "../lib/use-action";
import { money, type Listing, type Requester } from "../lib/client";
import { PropertyGallery } from "./property-gallery";
import { propertyFacts, propertyKind } from "../lib/property-details";
import { AdminContent } from "./admin-content";
import { AdminUsage } from "./admin-usage";

type Enquiry = { id: number; title: string; customer: string; question: string; resolved: boolean };
const modules = [
  { id: "usage", label: "AI usage", description: "Track provider calls, token usage, and estimated spend.", icon: "M4 19h16m-13-4v-4m5 4V6m5 9V9" },
  { id: "content", label: "Prompt & knowledge base", description: "Draft, test, and publish the content that guides the property assistant.", icon: "M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5" },
  { id: "enquiries", label: "Support enquiries", description: "Review questions and follow up with buyers.", icon: "M4 4h16v12H9l-5 4zM8 9h8m-8 3h5" },
  { id: "listings", label: "Property listings", description: "Review published and draft properties across Doorline.", icon: "m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7" },
] as const;

export function Admin({ api, profile }: { api: Requester; profile: WorkspaceProfile }) {
  const [tab, setTab] = useState<(typeof modules)[number]["id"]>("usage");
  const [properties, setProperties] = useState<Listing[]>([]);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const propertyDialog = useRef<HTMLDialogElement>(null);
  const [entries, setEntries] = useState<Enquiry[]>([]);
  const [suggestions, setSuggestions] = useState<Record<number, string>>({});
  const { error, setError, run, busy } = useAction();

  useEffect(() => {
    if (tab === "listings") api<Listing[]>("/admin/listings").then(setProperties).catch(reason => setError(reason.message));
    if (tab === "enquiries") api<Enquiry[]>("/admin/enquiries").then(setEntries).catch(reason => setError(reason.message));
  }, [api, tab, setError]);

  useEffect(() => {
    const dialog = propertyDialog.current;
    if (selectedListing && dialog && !dialog.open) dialog.showModal();
    if (!selectedListing && dialog?.open) dialog.close();
  }, [selectedListing]);

  const active = modules.find(item => item.id === tab) ?? modules[0];

  return <WorkspaceFrame profile={profile} title={active.label} navigation={<div className="workspace-navigation">
      <h2>Administration</h2>
      <nav aria-label="Administrator modules">
        {modules.map(item => <button data-workspace-nav type="button" key={item.id}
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
    </div>}>
    <main className="admin-main workspace-content">
      <header className="workspace-page-heading admin-heading"><h1>{active.label}</h1><p>{active.description}</p></header>
      {error && <p className="error" role="alert">{error}</p>}
      {tab === "usage" && <AdminUsage api={api} />}
      {tab === "content" && <AdminContent api={api} />}
      {tab === "listings" && (properties.length === 0
        ? <p className="panel">No properties published or drafted yet.</p>
        : <section className="panel admin-listings" aria-label="Property listings">
          <table>
            <thead><tr><th scope="col">Property</th><th scope="col">City</th><th scope="col">Price</th><th scope="col">Status</th><th scope="col">Details</th></tr></thead>
            <tbody>{properties.map(item => <tr key={item.id}>
              <th scope="row">{item.details.title}<small>{item.details.locality}</small></th>
              <td>{item.details.city}</td>
              <td>{money(item.details.price)}{item.details.market === "rent" && <small> / month</small>}</td>
              <td><span className="tag">{item.published ? "Published" : "Draft"}</span></td>
              <td><button type="button" className="soft-button" aria-label={"View " + item.details.title}
                onClick={() => setSelectedListing(item)}>View</button></td>
            </tr>)}</tbody>
          </table>
        </section>)}
      {tab === "enquiries" && <section className="admin-enquiries" aria-label="Support enquiries">
        {entries.length === 0 && <p className="panel">No enquiries yet.</p>}
        {entries.map(item => <article className="panel admin-enquiry" key={item.id}>
          <div className="line"><h2>{item.title}</h2><span className="tag">{item.resolved ? "Resolved" : "Open"}</span></div>
          <p>{item.question}</p><a href={"tel:" + item.customer}>{item.customer}</a>
          {!item.resolved && <div className="actions">
            <button className="soft-button" disabled={busy} onClick={() => void run(async () => {
              const result = await api<{ text: string }>("/admin/enquiries/" + item.id + "/suggestion", {});
              setSuggestions(current => ({ ...current, [item.id]: result.text }));
            })}>Suggest a follow-up</button>
            <button disabled={busy} onClick={() => void run(async () => {
              await api("/admin/enquiries/" + item.id + "/resolve", {});
              setEntries(await api<Enquiry[]>("/admin/enquiries"));
            })}>Mark resolved</button>
          </div>}
          {suggestions[item.id] && <p role="status">{suggestions[item.id]}</p>}
        </article>)}
      </section>}
      <dialog ref={propertyDialog} className="workspace-dialog buyer-property-dialog" aria-labelledby="admin-property-title"
        onCancel={event => { event.preventDefault(); setSelectedListing(null); }}>
        {selectedListing && <section className="buyer-property-details">
          <div className="line"><h2 id="admin-property-title">{selectedListing.details.title}</h2>
            <button type="button" className="subtle" onClick={() => setSelectedListing(null)}>Close</button></div>
          <p>{selectedListing.details.locality}, {selectedListing.details.city} · {propertyKind(selectedListing.details)} · {money(selectedListing.details.price)}
            {selectedListing.details.market === "rent" && " / month"}</p>
          {selectedListing.published && <PropertyGallery key={selectedListing.id} details={selectedListing.details} />}
          {selectedListing.details.description && <p>{selectedListing.details.description}</p>}
          <div className="property-facts">{propertyFacts(selectedListing.details).map(fact => <span key={fact}>{fact}</span>)}</div>
          {selectedListing.owner && <p>Owner <a href={"tel:" + selectedListing.owner}>{selectedListing.owner}</a></p>}
          <p>{selectedListing.viewers ?? 0} unique viewers</p>
        </section>}
      </dialog>
    </main>
  </WorkspaceFrame>;
}
