import { propertyFacts, propertyKind } from "../lib/property-details";
import { indiaToday } from "../lib/india-time";
import { FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Booking, date, Listing, money, Reply, Requester, Slot } from "../lib/client";

import { recordDictation, transcribeDictation } from "../lib/voice";
import { AssistantReply } from "./assistant-reply";
import { PropertyGallery, propertyCover } from "./property-gallery";
import { ViewingCard } from "./viewing-card";
import type { ViewingDetails } from "./viewing-card";

type DictationPhase = "idle" | "starting" | "recording" | "transcribing";

type Dictation = {
  controller: AbortController;
  stop?: () => void;
  send?: (message: string) => Promise<void>;
};

type Message = { id: number; role: string; body: string; cards?: Listing[]; audio?: string };

type HistoryPage = { messages: Message[]; next_before: number | null };

function mergeMessages(saved: Message[], incoming: Message[]) {
  const byId = new Map(saved.map(message => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((first, second) => first.id - second.id);
}

function PropertyCard({ listing, open }: { listing: Listing; open: () => void }) {
  const item = listing.details;
  const cover = propertyCover(item);
  return <button className="property-card" aria-label={"View details for " + item.title} onClick={open}>
    {cover ? <img loading="lazy" src={cover} alt={item.title} referrerPolicy="no-referrer" /> : <div className="property-placeholder" aria-hidden="true">⌂</div>}
    <div><strong>{item.title}</strong><span>{item.locality}, {item.city}</span><span>{money(item.price)}{item.market === "rent" && " / month"} · {propertyKind(item)}{item.price_negotiable && " · Negotiable"}</span><span className="property-details-link">View details ↗</span></div>
  </button>;
}

export function Chat({ api, phone, conversationId, title, onMessage }: {
  api: Requester; phone: string; conversationId: number; title: string; onMessage: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [selected, setSelected] = useState<Listing | null>(null);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [viewingDay, setViewingDay] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [chosen, setChosen] = useState<Slot | null>(null);
  const [bookings, setBookings] = useState<ViewingDetails[]>([]);
  const [viewBookings, setViewBookings] = useState(false);
  const [loadingViewings, setLoadingViewings] = useState(false);
  const [sendingViewing, setSendingViewing] = useState(false);
  const [viewingError, setViewingError] = useState("");
  const [viewingsError, setViewingsError] = useState("");
  const [acceptingViewing, setAcceptingViewing] = useState<number | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<{ listingId: number; booking: ViewingDetails } | null>(null);
  const [callback, setCallback] = useState(false);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dictationPhase, setDictationPhase] = useState<DictationPhase>("idle");
  const dictation = useRef<Dictation | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const propertyPanel = useRef<HTMLElement>(null);
  const viewingsPanel = useRef<HTMLElement>(null);
  const working = useRef(false);

  const firstMessage = useRef<HTMLDivElement>(null);
  const scrollAnchor = useRef<{ element: HTMLDivElement; top: number } | null>(null);
  const latestId = messages.at(-1)?.id;

  const loadHistory = useCallback(async (before?: number) => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const page = await api<HistoryPage>("/chat/history?conversation_id=" + conversationId + (before ? "&before=" + before : ""));
      if (before && firstMessage.current && page.messages.length) {
        scrollAnchor.current = {
          element: firstMessage.current,
          top: firstMessage.current.getBoundingClientRect().top,
        };
      }
      setMessages(current => mergeMessages(page.messages, current));
      setNextBefore(page.next_before);
    } catch {
      setHistoryError("Couldn’t load chat history.");
    } finally {
      setHistoryLoading(false);
    }
  }, [api, conversationId]);

  useEffect(() => { void loadHistory(); }, [loadHistory]);
  useLayoutEffect(() => {
    const anchor = scrollAnchor.current;
    if (!anchor) return;
    scrollAnchor.current = null;
    transcript.current?.scrollBy(0, anchor.element.getBoundingClientRect().top - anchor.top);
  }, [messages]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [latestId, busy]);
  useEffect(() => { propertyPanel.current?.scrollIntoView({ block: "nearest" }); }, [selected, chosen, viewingReceipt]);
  useEffect(() => {
    if (viewBookings) viewingsPanel.current?.scrollIntoView({ block: "nearest" });
  }, [viewBookings]);
  useEffect(() => () => dictation.current?.controller.abort(), []);
  useEffect(() => {
    if (!composer.current) return;
    composer.current.style.height = "auto";
    composer.current.style.height = Math.min(composer.current.scrollHeight, 144) + "px";
  }, [draft]);

  async function run(action: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    try { await action(); } catch (reason) { setError((reason as Error).message); }
    finally { working.current = false; setBusy(false); }
  }

  function open(listing: Listing) {
    void run(async () => {
      const value = await api<Listing>("/listings/" + listing.id);
      setSelected(value); setAvailabilityOpen(false); setViewingDay(""); setSlots([]); setChosen(null); setCallback(false); setQuestion(""); setNotice(""); setViewingError("");
    });
  }

  function loadViewings() {
    void run(async () => {
      setViewBookings(true);
      viewingsPanel.current?.scrollIntoView({ block: "nearest" });
      setLoadingViewings(true);
      setViewingsError("");
      try {
        setBookings(await api<ViewingDetails[]>("/bookings"));
      } catch (reason) {
        setViewingsError((reason as Error).message);
      } finally {
        setLoadingViewings(false);
      }
    });
  }

  function requestViewing(property: Listing, slot: Slot) {
    void run(async () => {
      setSendingViewing(true);
      setViewingError("");
      setNotice("");
      try {
        const result = await api<Pick<Booking, "id" | "status">>("/bookings", { slot: slot.id, consent: true });
        const booking: ViewingDetails = { ...result, title: property.details.title, starts_at: slot.starts_at };
        setBookings(current => current.some(item => item.id === booking.id)
          ? current.map(item => item.id === booking.id ? { ...item, ...booking } : item)
          : [...current, booking]);
        setViewingReceipt({ listingId: property.id, booking });
        setChosen(null);
        setSlots([]);
      } catch (reason) {
        setViewingError((reason as Error).message);
      } finally {
        setSendingViewing(false);
      }
    });
  }

  function acceptViewing(item: ViewingDetails) {
    void run(async () => {
      setAcceptingViewing(item.id);
      setViewingsError("");
      try {
        await api("/bookings/" + item.id + "/accept-proposal", {});
        setBookings(current => current.map(booking => booking.id === item.id
          ? { ...booking, status: "confirmed", starts_at: booking.proposed_at ?? booking.starts_at, proposed_at: undefined }
          : booking));
      } catch (reason) {
        setViewingsError((reason as Error).message);
      } finally {
        setAcceptingViewing(null);
      }
    });
  }

  async function sendMessage(message: string) {
    const text = message.trim();
    if (!text) return;
    if (text.length > 3000) {
      setError("Shorten your message to 3,000 characters before sending.");
      return;
    }
    await run(async () => {
      const recentListings = [...messages].reverse().find(message => message.cards?.length)?.cards ?? [];
      const reply = await api<Reply>("/chat", {
        message: text, conversation_id: conversationId, selected: selected?.id, recent_listings: recentListings.slice(0, 8).map(listing => listing.id),
      });
      setMessages(current => mergeMessages(current, [{ id: reply.message_ids.user, role: "user", body: text },
        { id: reply.message_ids.assistant, role: "assistant", body: reply.text, cards: reply.cards, audio: reply.audio }]));
      onMessage();
      if (reply.slots.length && selected) setSlots(reply.slots.filter(slot => slot.listing === selected.id));
      setDraft("");
    });
  }

  function endRecording(send?: (message: string) => Promise<void>) {
    const current = dictation.current;
    if (!current?.stop) return;
    current.send = send;
    setDictationPhase("transcribing");
    current.stop();
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (dictationPhase === "recording") {
      endRecording(sendMessage);
    } else if (dictationPhase === "idle") {
      void sendMessage(draft);
    }
  }

  async function startDictation() {
    if (dictation.current || working.current) return;
    const current: Dictation = { controller: new AbortController() };
    const { signal } = current.controller;
    dictation.current = current;
    setError("");
    setDictationPhase("starting");
    try {
      const recording = await recordDictation(signal);
      current.stop = recording.stop;
      setDictationPhase("recording");
      const audio = await recording.audio;
      if (signal.aborted) return;
      setDictationPhase("transcribing");
      const spoken = await transcribeDictation(api, audio, signal);
      if (signal.aborted) return;
      const message = [draft.trim(), spoken.trim()].filter(Boolean).join(" ");
      setDraft(message);
      if (current.send) await current.send(message);
      else composer.current?.focus();
    } catch (error) {
      if (!signal.aborted) {
        setError(error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access in your browser, then try again."
          : (error as Error).message);
      }
    } finally {
      if (dictation.current === current) {
        dictation.current = null;
        setDictationPhase("idle");
      }
    }
  }

  function cancelDictation() {
    dictation.current?.controller.abort();
    dictation.current = null;
    setDictationPhase("idle");
  }

  const recording = dictationPhase === "recording";
  const dictating = dictationPhase !== "idle";
  const processingDictation = dictationPhase === "starting" || dictationPhase === "transcribing";

  function loadViewingTimes(listingId: number, day = "") {
    setAvailabilityOpen(true);
    void run(async () => {
      const values = await api<Slot[]>("/listings/" + listingId + "/slots" + (day ? "?day=" + day : ""));
      setSlots(values);
      setChosen(null);
      setViewingError("");
      setNotice(values.length ? "" : day ? "No viewing times on this date." : "The owner has no upcoming viewing times.");
    });
  }

  const selectedReceipt = viewingReceipt && selected?.id === viewingReceipt.listingId
    ? bookings.find(item => item.id === viewingReceipt.booking.id) ?? viewingReceipt.booking
    : null;

  return <main className="conversation">
    <div className="chat-toolbar"><span className="assistant-mark">⌂</span><strong title={title}>{title === "New chat" ? "Home search" : title}</strong>
      <button className="subtle" disabled={busy} aria-expanded={viewBookings}
        onClick={() => viewBookings ? setViewBookings(false) : loadViewings()}>My viewings</button></div>
    <div className="chat-scroll" ref={transcript} tabIndex={0} role="region" aria-label="Conversation messages">
      <div className="chat-content">
    {viewBookings && <section ref={viewingsPanel} className="panel viewing-panel" aria-label="My viewings">
      <div className="line"><h2>My viewings</h2><button className="subtle" disabled={busy} onClick={loadViewings}>Refresh status</button></div>
      {loadingViewings && <p className="viewing-progress" role="status"><span aria-hidden="true" />Checking your viewing status…</p>}
      {viewingsError && <p className="error" role="alert">{viewingsError}</p>}
      {!loadingViewings && !viewingsError && bookings.length === 0 && <p>No viewing requests yet.</p>}
      {bookings.map(item => <ViewingCard key={item.id} viewing={item}>
        {item.status === "pending" && item.proposed_at && <button disabled={busy} onClick={() => acceptViewing(item)}>
          {acceptingViewing === item.id ? "Confirming…" : "Accept " + date(item.proposed_at)}
        </button>}
      </ViewingCard>)}
    </section>}
    <div className="dialogue">
      {(historyLoading || historyError || nextBefore !== null) && <div>
        {historyLoading && <p role="status">{messages.length ? "Loading earlier messages…" : "Loading chat history…"}</p>}
        {historyError && <p className="error" role="alert">{historyError}</p>}
        {!historyLoading && (nextBefore || historyError) && <button className="subtle" onClick={() => void loadHistory(nextBefore ?? undefined)}>
          {historyError ? "Retry loading history" : "Load earlier messages"}
        </button>}
      </div>}
      {!historyLoading && !historyError && messages.length === 0 && <section className="welcome"><div aria-hidden="true" className="welcome-icon">⌂</div><h1>Find a place to call home.</h1>
        <p>Tell us where you’d like to rent or buy.</p>
        <div className="suggestions">{["Find a home to rent", "Find a home to buy", "தமிழில் பேசலாம்"].map(prompt => <button className="pill" key={prompt} disabled={dictating} onClick={() => setDraft(prompt)}>{prompt} ↗</button>)}</div></section>}
      {messages.map((message, index) => <div key={message.id} ref={index === 0 ? firstMessage : undefined} className={"message " + (message.role === "user" ? "mine" : "theirs")}>
        {message.role === "assistant" ? <AssistantReply body={message.body} /> : <p>{message.body}</p>}
        {message.audio && <audio controls src={"data:audio/wav;base64," + message.audio} />}
        {message.cards && message.cards.length > 0 && <div className="cards">{message.cards.map(listing => <PropertyCard key={listing.id} listing={listing} open={() => open(listing)} />)}</div>}
      </div>)}
      {busy && !sendingViewing && !loadingViewings && acceptingViewing === null && <p className="working" role="status">Working on it…</p>}
      <div ref={end} />
    </div>
    {selected && <section ref={propertyPanel} className="panel selected">
      <div className="line"><h2>{selected.details.title}</h2><button className="subtle" disabled={sendingViewing} onClick={() => { setSelected(null); setNotice(""); }}>Close</button></div>
      <p>{selected.details.locality}, {selected.details.city} · {money(selected.details.price)}{selected.details.market === "rent" && " / month"} · {propertyKind(selected.details)}{selected.details.price_negotiable && " · Negotiable"}</p>
      <PropertyGallery key={selected.id} details={selected.details} />
      {selected.details.description && <p>{selected.details.description}</p>}
      <div className="property-facts">{propertyFacts(selected.details).map(fact => <span key={fact}>{fact}</span>)}</div>
      <div className="actions"><button disabled={busy} onClick={() => loadViewingTimes(selected.id, viewingDay)}>Check viewing times</button>
        <button onClick={() => setCallback(!callback)}>Ask the owner to call</button></div>
      {(availabilityOpen || slots.length > 0) && <div className="actions">
        <label>Viewing date (IST)<input type="date" min={indiaToday()} value={viewingDay} disabled={busy}
          onChange={event => {
            setViewingDay(event.target.value);
            loadViewingTimes(selected.id, event.target.value);
          }} /></label>
        {viewingDay && <button disabled={busy} onClick={() => { setViewingDay(""); loadViewingTimes(selected.id); }}>Show next available</button>}
      </div>}
      {slots.length > 0 && <div className="actions">{slots.map(slot => <button aria-pressed={chosen?.id === slot.id} key={slot.id} disabled={sendingViewing} onClick={() => { setChosen(slot); setViewingError(""); }}>{date(slot.starts_at)}</button>)}</div>}
      {chosen && <div className="confirm">
        <h3>Request a viewing</h3>
        <p>{date(chosen.starts_at)}. We’ll share {phone} with the owner so they can respond.</p>
        {sendingViewing && <p className="viewing-progress" role="status"><span aria-hidden="true" />Sending your request…</p>}
        {viewingError && <p className="error" role="alert">{viewingError}</p>}
        <div className="actions">
          <button className="primary" disabled={busy} onClick={() => requestViewing(selected, chosen)}>
            {sendingViewing ? "Sending…" : "Send viewing request"}
          </button>
          <button className="subtle" disabled={sendingViewing} onClick={() => { setChosen(null); setViewingError(""); }}>Cancel</button>
        </div>
      </div>}
      {selectedReceipt && <div aria-live="polite">
        <ViewingCard viewing={selectedReceipt}>
          <button className="subtle" disabled={busy} onClick={loadViewings}>See in My viewings</button>
        </ViewingCard>
      </div>}
      {callback && <form className="confirm" onSubmit={event => {
        event.preventDefault();
        void run(async () => { await api("/enquiries", { listing: selected.id, question: question.trim(), consent: true }); setNotice("Your callback request is in the property owner’s inbox."); setQuestion(""); setCallback(false); });
      }}><label>Your question<input required minLength={3} maxLength={1000} value={question} onChange={e => setQuestion(e.target.value)} /></label>
        <p>Send your question and share {phone} with the owner of {selected.details.title}.</p>
        <button className="primary" disabled={busy || question.trim().length < 3}>Request owner callback</button></form>}
      {notice && <p role="status">{notice}</p>}
    </section>}
      </div>
    </div>
    <div className="composer-wrap">
      {error && <p className="error" role="alert">{error}</p>}
      {dictating && <div className="dictation-status" role="status">
        {recording && <span className="dictation-dot" aria-hidden="true" />}
        <span>{recording ? "Listening. Tap the mic to review, or press Send." :
          dictationPhase === "starting" ? "Opening the microphone…" : "Transcribing your message…"}</span>
        <button className="subtle" type="button" onClick={cancelDictation}>Cancel</button>
      </div>}
      <form className="composer" onSubmit={send}>
        <textarea ref={composer} aria-label="Message" placeholder="Ask about a home…" rows={1}
          dir="auto" maxLength={3000} value={draft} readOnly={busy || dictating}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!busy && !processingDictation) event.currentTarget.form?.requestSubmit();
            }
          }} />
        <button className={"mic" + (recording ? " mic-recording" : "")} type="button"
          aria-label={recording ? "Stop and review dictation" : "Start dictation"} aria-pressed={recording}
          title={recording ? "Stop and review dictation" : "Start dictation"}
          disabled={busy || processingDictation}
          onClick={() => recording ? endRecording() : void startDictation()}>
          {recording ? <span className="dictation-stop" aria-hidden="true" /> :
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6" /></svg>}
        </button>
        <button className="send" aria-label="Send message" disabled={busy || processingDictation || (!recording && !draft.trim())}>↑</button>
      </form>
      <p className="composer-note">Type a message or use the mic to dictate</p>
    </div>
  </main>;
}
