import { WorkspaceFrame, type WorkspaceProfile } from "./workspace-frame";
import { useEffect, useRef, useState } from "react";
import { MEDIA_ACCEPT, validatePropertyMedia } from "../lib/property-media";
import type { PropertyMedia } from "../lib/property-media";
import { OwnerMediaPreview } from "./owner-media-preview";
import type { MediaPreview } from "./owner-media-preview";
import { OwnerPropertyFields } from "./owner-property-fields";
import { propertyCover } from "./property-gallery";
import { isLand, propertyKind } from "../lib/property-details";
import { OwnerViewingSchedule } from "./owner-viewing-schedule";
import { fromIndianLocal, nextIndianMinute } from "../lib/india-time";
import { useAction } from "../lib/use-action";
import type { FormEvent } from "react";
import { Booking, date, Listing, money, Requester, status } from "../lib/client";

type OwnerModule = "overview" | "listings" | "requests" | "callbacks";

const modules: { id: OwnerModule; label: string; description: string; icon: string }[] = [
  { id: "overview", label: "Overview", description: "See what’s live, who’s waiting, and where to follow up.", icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" },
  { id: "listings", label: "Properties", description: "Manage your listings and viewing availability.", icon: "m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7" },
  { id: "requests", label: "Viewing requests", description: "Accept requests or propose another time.", icon: "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2" },
  { id: "callbacks", label: "Callback requests", description: "Follow up with buyers who asked to speak with you.", icon: "M4 4h16v12H9l-5 4zM8 9h8m-8 3h5" },
];

type OwnerCallback = { id: number; listing: number; title: string; customer: string; question: string; resolved: boolean };

function listingForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const get = (key: string) => String(data.get(key) || "").trim();
  const number = (key: string) => get(key) === "" ? null : Number(get(key));
  const scenario = get("scenario");
  const pets = get("pets_allowed");
  const lift = get("lift_available");
  const floors = get("floors");
  return {
    title: get("title"), city: get("city"), locality: get("locality"), address: get("address"),
    market: scenario === "rent" ? "rent" : "sale", property_type: scenario === "land" ? "land" : "home",
    price: Number(get("price")), bhk: Number(get("bhk")), price_negotiable: data.has("price_negotiable"),
    deposit: number("deposit"), area: number("area"), monthly_maintenance: number("monthly_maintenance"),
    minimum_lease_months: number("minimum_lease_months"), pets_allowed: pets === "" ? null : pets === "true",
    home_style: get("home_style") || null, furnishing: get("furnishing") || null, parking: get("parking") || null,
    apartment_name: get("apartment_name") || null, floors: floors ? floors.split(",").map(Number) : [],
    lift_available: lift === "" ? null : lift === "true",
    available_from: get("available_from") || null, plot_use: get("plot_use") || null,
    plot_dimensions: get("plot_dimensions"), road_width_ft: number("road_width_ft"), approval_details: get("approval_details"),
    facing: get("facing"), amenities: get("amenities"), description: get("description"), aliases: get("aliases"),
    published: data.has("published"),
  };
}

export function Owner({ api, profile }: { api: Requester; profile: WorkspaceProfile }) {
  const [items, setItems] = useState<Listing[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [proposing, setProposing] = useState<number | null>(null);
  const [callbacks, setCallbacks] = useState<OwnerCallback[] | null>(null);
  const [retainedMedia, setRetainedMedia] = useState<PropertyMedia[]>([]);
  const [uploads, setUploads] = useState<File[]>([]);
  const [legacyCover, setLegacyCover] = useState("");
  const [preview, setPreview] = useState<MediaPreview | null>(null);
  const [mediaError, setMediaError] = useState("");
  const [editor, setEditor] = useState<Listing | "new" | null>(null);
  const [tab, setTab] = useState<OwnerModule>("overview");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [market, setMarket] = useState("all");
  const [visibility, setVisibility] = useState("all");
  const editorDialog = useRef<HTMLDialogElement>(null);
  const { error, setError, run, busy } = useAction();

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([api<Listing[]>("/owner/listings"), api<Booking[]>("/owner/bookings")])
      .then(([properties, visits]) => {
        if (!active) return;
        if (properties.status === "fulfilled") setItems(properties.value);
        else setError("Couldn’t load your properties.");
        if (visits.status === "fulfilled") setBookings(visits.value);
        else if (properties.status === "fulfilled") setError("Couldn’t load your viewing requests.");
        setLoading(false);
      });
    return () => { active = false; };
  }, [api, setError]);

  useEffect(() => {
    let active = true;
    function refreshCallbacks() {
      api<OwnerCallback[]>("/owner/enquiries")
        .then(items => { if (active) setCallbacks(items); })
        .catch(reason => { if (active) setError(reason.message); });
    }
    refreshCallbacks();
    window.addEventListener("focus", refreshCallbacks);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshCallbacks);
    };
  }, [api, setError]);

  const pendingCallbacks = callbacks?.filter(item => !item.resolved).length ?? 0;
  const pendingViewings = bookings.filter(item => item.status === "pending").length;
  const publishedCount = items.filter(item => item.published).length;
  const viewerCount = items.reduce((total, item) => total + Number(item.viewers ?? 0), 0);
  const publishedShare = items.length ? Math.round(publishedCount / items.length * 100) : 0;
  const searchText = search.trim().toLocaleLowerCase();
  const visibleItems = items.filter(({ details, published }) =>
    (market === "all" || (market === "land" ? isLand(details) : market === details.market && !isLand(details)))
    && (visibility === "all" || published === (visibility === "published"))
    && [details.title, details.locality, details.city].some(value => value.toLocaleLowerCase().includes(searchText)));
  const module = modules.find(item => item.id === tab) ?? modules[0];

  useEffect(() => {
    const dialog = editorDialog.current;
    if (editor && !dialog?.open) dialog?.showModal();
    if (!editor && dialog?.open) dialog.close();
  }, [editor]);

  function openEditor(listing: Listing | "new") {
    setError("");
    setRetainedMedia(listing === "new" ? [] : listing.details.media ?? []);
    setLegacyCover(listing === "new" ? "" : listing.details.photo ?? "");
    setUploads([]);
    setPreview(null);
    setMediaError("");
    setEditor(listing);
  }

  function selectModule(next: OwnerModule) {
    setTab(next);
    setProposing(null);
    window.scrollTo({ top: 0 });
    if (next === "requests") void run(async () => setBookings(await api<Booking[]>("/owner/bookings")));
    if (next === "callbacks") void run(async () => setCallbacks(await api<OwnerCallback[]>("/owner/enquiries")));
  }

  function openListings(nextVisibility = "all") {
    setSearch("");
    setMarket("all");
    setVisibility(nextVisibility);
    selectModule("listings");
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = new FormData();
    payload.set("listing", JSON.stringify({ ...listingForm(event.currentTarget), photo: legacyCover }));
    payload.set("retained_media", JSON.stringify(retainedMedia.map(item => item.id)));
    uploads.forEach(file => payload.append("media", file));
    void run(async () => {
      if (editor && editor !== "new") await api("/owner/listings/" + editor.id, payload, "PUT");
      else await api("/owner/listings", payload);
      setEditor(null);
      setItems(await api<Listing[]>("/owner/listings"));
    });
  }

  const mediaBytes = retainedMedia.reduce((total, item) => total + item.size, 0)
    + uploads.reduce((total, file) => total + file.size, 0);

  return <WorkspaceFrame profile={profile} title={module.label} navigation={<div className="workspace-navigation">
      <h2>Owner workspace</h2>
      <nav aria-label="Owner modules">
        {modules.map(item => {
          const count = item.id === "requests" ? pendingViewings : item.id === "callbacks" ? pendingCallbacks : 0;
          return <button data-workspace-nav key={item.id} type="button" aria-current={tab === item.id ? "page" : undefined}
            onClick={() => selectModule(item.id)}>
            <svg className="owner-module-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
            <span>{item.label}</span>
            {count > 0 && <span className="owner-module-count" aria-label={count + " pending"}>{count}</span>}
          </button>;
        })}
      </nav>
    </div>}>
    <main className="owner-content workspace-content">
      <header className="workspace-page-heading owner-page-heading">
        <div><h1>{tab === "listings" ? "Your properties" : tab === "overview" ? "Portfolio overview" : module.label}</h1><p>{module.description}</p></div>
        {(tab === "overview" || tab === "listings") && <button className="primary owner-add" onClick={() => {
          openEditor("new");
        }}>
          <span aria-hidden="true">＋</span> Add property
        </button>}
      </header>
      {error && !editor && <p role="alert" className="error owner-alert">{error}</p>}
      {tab === "overview" ? <>
        <dl className="owner-stats">
          <div><dt>Published properties</dt><dd>{loading ? "…" : publishedCount}</dd></div>
          <div><dt>Pending viewings</dt><dd>{loading ? "…" : pendingViewings}</dd></div>
          <div><dt>Callback requests</dt><dd>{callbacks === null ? "…" : pendingCallbacks}</dd></div>
        </dl>
        <div className="owner-overview-grid">
          <section className="panel owner-overview-card" aria-labelledby="owner-ai-title">
            <h2 id="owner-ai-title">Your listings in buyer chat</h2>
            <p>Published properties appear in Doorline’s AI property search.</p>
            <div className="owner-ai-progress">
              <strong>{loading ? "…" : publishedCount} of {loading ? "…" : items.length} published</strong>
              <progress aria-label="Share of properties published" value={loading ? undefined : publishedShare} max={100} />
              {!loading && <small>{viewerCount} listing views across your portfolio</small>}
            </div>
            <button onClick={() => openListings()}>Manage properties</button>
          </section>
          <section className="panel owner-overview-card" aria-labelledby="owner-inbox-title">
            <h2 id="owner-inbox-title">Needs attention</h2>
            <p>{loading || callbacks === null ? "Checking requests…" : pendingViewings + " viewing requests and " + pendingCallbacks + " callbacks are waiting."}</p>
            <div className="actions">
              <button onClick={() => selectModule("requests")}>Open viewing requests</button>
              <button onClick={() => selectModule("callbacks")}>Open callbacks</button>
            </div>
          </section>
          <section className="panel owner-overview-card" aria-labelledby="owner-recent-title">
            <h2 id="owner-recent-title">Recently added</h2>
            {loading ? <p>Loading properties…</p> : items[0] ? <button className="owner-recent-title" onClick={() => openEditor(items[0])}>
              {items[0].details.title}
            </button> : <p>Your first property will appear here after you save it.</p>}
            <button onClick={() => openListings()}>See all properties</button>
          </section>
        </div>
      </> : tab === "listings" ? <>
        <section className="owner-portfolio" aria-labelledby="owner-listings-title">
          <div className="owner-listings-heading"><h2 id="owner-listings-title">Listings</h2>
            {!loading && <p>{visibleItems.length} of {items.length} properties</p>}
          </div>
          <div className="owner-filters">
            <input type="search" aria-label="Search your properties" placeholder="Search by property or city"
              value={search} onChange={event => setSearch(event.target.value)} />
            <select aria-label="Listing type" value={market} onChange={event => setMarket(event.target.value)}>
              <option value="all">All types</option><option value="sale">Homes for sale</option><option value="rent">Rentals</option><option value="land">Land for sale</option>
            </select>
            <select aria-label="Publication status" value={visibility} onChange={event => setVisibility(event.target.value)}>
              <option value="all">All statuses</option><option value="published">Published</option><option value="draft">Draft</option>
            </select>
          </div>
          {loading && <p className="owner-empty" role="status">Loading properties…</p>}
          {!loading && !visibleItems.length && <div className="owner-empty">
            <h3>{items.length ? "No matching properties" : "Add your first property"}</h3>
            <p>{items.length ? "Try a different search or clear your filters." : "Publish a listing to make it available to buyers in chat."}</p>
            {items.length > 0 && <button onClick={() => { setSearch(""); setMarket("all"); setVisibility("all"); }}>Clear filters</button>}
          </div>}
          <div className="owner-grid">{visibleItems.map(item => {
            const cover = item.published ? propertyCover(item.details) : undefined;
            return <article className="panel owner-card" key={item.id}>
            <div className="owner-card-top" data-cover={Boolean(cover)}>
              {cover ? <img className="owner-card-cover" src={cover} alt="" loading="lazy" referrerPolicy="no-referrer" />
                : <span className="owner-property-symbol" aria-hidden="true">{isLand(item.details) ? "◇" : "⌂"}</span>}
              <span className={item.published ? "tag owner-live" : "tag owner-draft"}>{item.published ? "Published" : "Draft"}</span>
            </div>
            <div className="owner-card-details">
              <p className="owner-card-market">{item.details.market === "rent" ? "For rent" : "For sale"} · {propertyKind(item.details)}</p>
              <h3>{item.details.title}</h3>
              <p>{item.details.locality}, {item.details.city}</p>
            </div>
            <p className="owner-price">{money(item.details.price)}{item.details.market === "rent" && <small> / month</small>}{item.details.price_negotiable && <small> · Negotiable</small>}</p>
            <div className="owner-card-footer">
              <span>{item.viewers ?? 0} unique viewers</span>
              <button onClick={() => openEditor(item)}>Edit listing</button>
            </div>
            <div className="owner-card-actions">
              <OwnerViewingSchedule listing={item} api={api}
                refresh={async () => setItems(await api<Listing[]>("/owner/listings"))} />
              <button type="button" className="subtle" disabled={busy} onClick={() => void run(async () => {
                await api("/owner/listings/" + item.id, { ...item.details, published: !item.published }, "PUT");
                setItems(await api<Listing[]>("/owner/listings"));
              })}>{item.published ? "Unpublish" : "Publish"}</button>
            </div>
          </article>;
          })}</div>
        </section>
    </> : tab === "requests" ? <section className="owner-viewing-requests" aria-label="Viewing requests">
      {(loading || busy) && !bookings.length && <p className="panel" role="status">Loading viewing requests…</p>}
      {!loading && !busy && !bookings.length && <p className="panel">No viewing requests yet.</p>}
      {bookings.map(item => {
        const isPending = item.status === "pending";
        const hasProposal = isPending && Boolean(item.proposed_at);
        const proposalOpen = isPending && proposing === item.id;
        const actions = isPending ? ["confirmed", "declined"] : item.status === "confirmed" ? ["cancelled"] : [];
        return <article key={item.id} className="panel owner-viewing-request">
          <header className="owner-viewing-heading">
            <h2>{item.title}</h2>
            <span className="tag owner-viewing-status" data-status={item.status}>
              {hasProposal ? "Awaiting buyer confirmation" : isPending ? "Awaiting your response" : status(item.status)}
            </span>
          </header>
          <dl className="owner-viewing-summary">
            <div><dt>{item.status === "confirmed" ? "Viewing time" : "Requested time"}</dt><dd>{date(item.starts_at)} IST</dd></div>
            <div><dt>Buyer contact</dt><dd><a href={"tel:" + item.customer}>{item.customer}</a></dd></div>
            {hasProposal && item.proposed_at && <div><dt>Proposed time</dt><dd>{date(item.proposed_at)} IST</dd></div>}
          </dl>
          {actions.length > 0 && <div className="owner-viewing-actions">
            {isPending && <button type="button" aria-expanded={proposalOpen} aria-controls={"viewing-proposal-" + item.id}
              disabled={busy} onClick={() => setProposing(proposalOpen ? null : item.id)}>Propose another time</button>}
            {actions.map(value => <button key={value} type="button" className={value === "confirmed" ? "primary" : undefined}
              disabled={busy} onClick={() => void run(async () => {
                await api("/owner/bookings/" + item.id, { status: value });
                if (proposing === item.id) setProposing(null);
                setBookings(await api<Booking[]>("/owner/bookings"));
              })}>{value === "confirmed" ? "Accept" : value === "declined" ? "Decline" : "Cancel viewing"}</button>)}
          </div>}
          <div id={"viewing-proposal-" + item.id} hidden={!proposalOpen}>
            {proposalOpen && <form className="owner-viewing-proposal" onSubmit={event => {
              event.preventDefault();
              const form = event.currentTarget;
              const value = String(new FormData(form).get("proposal"));
              const startsAt = fromIndianLocal(value);
              if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
                setError("Choose a future time for the viewing.");
                return;
              }
              void run(async () => {
                await api("/owner/bookings/" + item.id + "/proposal", { starts_at: startsAt.toISOString() });
                setProposing(null);
                setBookings(await api<Booking[]>("/owner/bookings"));
              });
            }}>
              <label>New date and time (IST)<input autoFocus name="proposal" type="datetime-local" min={nextIndianMinute()} required /></label>
              <button className="primary" disabled={busy}>Send proposed time</button>
            </form>}
          </div>
        </article>;
      })}
    </section> : <section className="owner-viewing-requests" aria-label="Callback requests">
      {callbacks === null && <p className="panel" role="status">Loading callback requests…</p>}
      {callbacks?.length === 0 && <p className="panel">No callback requests for your listings yet.</p>}
      {callbacks?.map(item => <article className="panel request owner-callback-card" key={item.id}>
        <div className="line"><strong>{item.title}</strong>
          <span className="tag">{item.resolved ? "Contacted" : "Awaiting callback"}</span></div>
        <p>{item.question}</p>
        <div className="actions"><a href={"tel:" + item.customer}>{item.customer}</a>
          {!item.resolved && <button disabled={busy} onClick={() => void run(async () => {
            await api("/owner/enquiries/" + item.id + "/resolve", {});
            setCallbacks(current => current?.map(entry => entry.id === item.id ? { ...entry, resolved: true } : entry) ?? []);
          })}>Mark contacted</button>}
        </div>
      </article>)}
    </section>}
    </main>
    <dialog ref={editorDialog} className="workspace-dialog" aria-labelledby="owner-editor-title"
      onCancel={event => {
        event.preventDefault();
        if (!busy) setEditor(null);
      }}>
      {editor && <form className="editor" key={editor === "new" ? "new" : editor.id} onSubmit={save}>
        <header className="owner-editor-heading">
          <h2 id="owner-editor-title">{editor === "new" ? "Add a property" : "Edit property"}</h2>
          <button type="button" aria-label="Close property editor" disabled={busy} onClick={() => setEditor(null)}>×</button>
        </header>
        <div className="field-grid owner-editor-fields">
          <OwnerPropertyFields details={editor === "new" ? undefined : editor.details} />
          <section className="owner-media-field" aria-labelledby="owner-media-heading">
            <h3 id="owner-media-heading">Property photos and videos</h3>
            <label className="owner-upload-control">
              <span>Choose files</span>
              <input type="file" multiple accept={MEDIA_ACCEPT} disabled={busy} aria-describedby="property-media-limit"
                onChange={event => {
                  const next = uploads.concat(Array.from(event.currentTarget.files ?? []));
                  event.currentTarget.value = "";
                  const message = validatePropertyMedia([...retainedMedia,
                    ...next.map(file => ({ content_type: file.type, size: file.size }))]);
                  setMediaError(message);
                  if (!message) setUploads(next);
                }} />
            </label>
            <p id="property-media-limit">Up to 13 photos and 2 videos · {(mediaBytes / 1_000_000).toFixed(2)} of 20 MB</p>
            {mediaError && <p className="error" role="alert">{mediaError}</p>}
            {preview && <OwnerMediaPreview media={preview} api={api} close={() => setPreview(null)} />}
            {(retainedMedia.length > 0 || uploads.length > 0 || legacyCover) && <ul className="owner-media-list">
              {legacyCover && <li><span>Existing cover photo</span>
                <div className="owner-media-actions">
                  <button type="button" onClick={() => setPreview({ url: legacyCover })}>Preview</button>
                  <button type="button" disabled={busy} onClick={() => {
                    setLegacyCover("");
                    if (preview && "url" in preview) setPreview(null);
                  }}>Remove</button>
                </div></li>}
              {retainedMedia.map(item => <li key={item.id}><span>{item.filename}</span>
                <div className="owner-media-actions">
                  <button type="button" aria-label={"Preview " + item.filename} onClick={() => setPreview(item)}>Preview</button>
                  <button type="button" disabled={busy} onClick={() => {
                    if (preview === item) setPreview(null);
                    setRetainedMedia(current => current.filter(entry => entry.id !== item.id));
                    setMediaError("");
                  }}>Remove</button>
                </div></li>)}
              {uploads.map((file, index) => <li key={`${index}-${file.name}`}><span>{file.name}</span>
                <div className="owner-media-actions">
                  <button type="button" aria-label={"Preview " + file.name} onClick={() => setPreview(file)}>Preview</button>
                  <button type="button" disabled={busy} onClick={() => {
                    if (preview === file) setPreview(null);
                    setUploads(current => current.filter((_, position) => position !== index));
                    setMediaError("");
                  }}>Remove</button>
                </div></li>)}
            </ul>}
          </section>
          <label className="check"><input type="checkbox" name="published" defaultChecked={editor === "new" || editor.published} /> Published</label>
        </div>
        <footer className="owner-editor-footer">
          {error && <p role="alert" className="error">{error}</p>}
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => setEditor(null)}>Cancel</button>
            <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save listing"}</button>
          </div>
        </footer>
      </form>}
    </dialog>
  </WorkspaceFrame>;
}
