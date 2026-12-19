import { propertyFacts, propertyFloorLabel, propertyKind, propertyMapLink } from "../lib/property-details";
import { indiaToday } from "../lib/india-time";
import { FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Booking, date, Listing, money, Reply, Requester, Slot } from "../lib/client";

import { recordDictation, transcribeDictation } from "../lib/voice";
import { AssistantReply } from "./assistant-reply";
import { DoorlineIcon } from "./doorline-icon";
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

const suggestedSearches = [
  { icon: "home", label: "Buy a home", prompt: "Find a home to buy" },
  { icon: "pin", label: "Find a rental", prompt: "Find a home to rent" },
  { icon: "chat", label: "தமிழில் பேசலாம்", prompt: "தமிழில் பேசலாம்" },
] as const;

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
    <div><strong>{item.title}</strong><span>{item.locality}, {item.city}</span><span>{money(item.price)}{item.market === "rent" && " / month"} · {propertyKind(item)}{item.price_negotiable && " · Negotiable"}</span>{propertyFloorLabel(item) && <span>{propertyFloorLabel(item)}</span>}<span className="property-details-link">View details ↗</span></div>
  </button>;
}

export function Chat({ api, phone, conversationId, onViewings, onMessage }: {
  api: Requester; phone: string; conversationId: number | null; onViewings: () => void; onMessage: (conversationId: number) => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [historyLoading, setHistoryLoading] = useState(conversationId !== null);
  const [historyError, setHistoryError] = useState("");
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [viewingDay, setViewingDay] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [chosen, setChosen] = useState<Slot | null>(null);
  const [sendingViewing, setSendingViewing] = useState(false);
  const [viewingError, setViewingError] = useState("");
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
  const propertyDialog = useRef<HTMLDialogElement>(null);
  const working = useRef(false);
  const pendingConversation = useRef<number | null>(null);

  const firstMessage = useRef<HTMLDivElement>(null);
  const scrollAnchor = useRef<{ element: HTMLDivElement; top: number } | null>(null);
  const latestId = messages.at(-1)?.id;

  const loadHistory = useCallback(async (before?: number) => {
    if (conversationId === null) return;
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
  useEffect(() => {
    if (latestId !== undefined || pendingMessage) end.current?.scrollIntoView({ block: "nearest" });
  }, [latestId, pendingMessage, busy]);
  useEffect(() => {
    const dialog = propertyDialog.current;
    if (selected && dialog && !dialog.open) dialog.showModal();
    if (!selected && dialog?.open) dialog.close();
  }, [selected]);
  useEffect(() => () => dictation.current?.controller.abort(), []);
  useEffect(() => {
    if (!composer.current) return;
    composer.current.style.height = "auto";
    composer.current.style.height = Math.min(composer.current.scrollHeight, 144) + "px";
  }, [draft, pendingMessage]);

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

  function requestViewing(property: Listing, slot: Slot) {
    void run(async () => {
      setSendingViewing(true);
      setViewingError("");
      setNotice("");
      try {
        const result = await api<Pick<Booking, "id" | "status">>("/bookings", { slot: slot.id, consent: true });
        const booking: ViewingDetails = { ...result, title: property.details.title, starts_at: slot.starts_at };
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

  async function sendMessage(message: string) {
    const text = message.trim();
    if (!text) return;
    if (text.length > 3000) {
      setError("Shorten your message to 3,000 characters before sending.");
      return;
    }
    await run(async () => {
      setPendingMessage(text);
      try {
        const recentListings = [...messages].reverse().find(message => message.cards?.length)?.cards ?? [];
        let id = conversationId ?? pendingConversation.current;
        if (id === null) {
          const created = await api<{ id: number }>("/chat/conversations", {});
          id = created.id;
          pendingConversation.current = id;
        }
        const reply = await api<Reply>("/chat", {
          message: text, conversation_id: id, selected: selected?.id, recent_listings: recentListings.slice(0, 8).map(listing => listing.id),
        });
        setMessages(current => mergeMessages(current, [{ id: reply.message_ids.user, role: "user", body: text },
          { id: reply.message_ids.assistant, role: "assistant", body: reply.text, cards: reply.cards, audio: reply.audio }]));
        onMessage(id);
        if (reply.slots.length && selected) setSlots(reply.slots.filter(slot => slot.listing === selected.id));
        setDraft("");
      } finally {
        setPendingMessage(null);
      }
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
    ? viewingReceipt.booking
    : null;

  const mapLink = selected ? propertyMapLink(selected.details.address) : null;
  const emptyConversation = !historyLoading && !historyError && !messages.length && !pendingMessage && !selected;
  const composerPanel = <div className="composer-wrap">
      {error && !selected && <p className="error" role="alert">{error}</p>}
      {dictating && <div className="dictation-status" role="status">
        {recording && <span className="dictation-dot" aria-hidden="true" />}
        <span>{recording ? "Listening. Tap the mic to review, or press Send." :
          dictationPhase === "starting" ? "Opening the microphone…" : "Transcribing your message…"}</span>
        <button className="subtle" type="button" onClick={cancelDictation}>Cancel</button>
      </div>}
      <form className="composer" onSubmit={send}>
        <textarea ref={composer} aria-label="Message" placeholder="Describe the home you’re looking for…" rows={2}
          dir="auto" maxLength={3000} value={pendingMessage ? "" : draft} readOnly={busy || dictating}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!busy && !processingDictation) event.currentTarget.form?.requestSubmit();
            }
          }} />
        <div className="composer-tools">
        <button className={"mic" + (recording ? " mic-recording" : "")} type="button"
          aria-label={recording ? "Stop and review dictation" : "Start dictation"} aria-pressed={recording}
          title={recording ? "Stop and review dictation" : "Start dictation"}
          disabled={busy || processingDictation}
          onClick={() => recording ? endRecording() : void startDictation()}>
          {recording ? <span className="dictation-stop" aria-hidden="true" /> :
            <DoorlineIcon name="mic" />}
          <span>{recording ? "Stop" : "Voice"}</span>
        </button>
        <button className="send" aria-label="Send message" disabled={busy || processingDictation || (!recording && !draft.trim())}><DoorlineIcon name="send" /></button>
        </div>
      </form>
    </div>;

  return <main className="conversation">
    <div className="chat-scroll" ref={transcript} tabIndex={0} role="region" aria-label="Conversation messages">
      <div className="chat-content">
    <div className="dialogue">
      {(historyLoading || historyError || nextBefore !== null) && <div>
        {historyLoading && <p role="status">{messages.length ? "Loading earlier messages…" : "Loading chat history…"}</p>}
        {historyError && <p className="error" role="alert">{historyError}</p>}
        {!historyLoading && (nextBefore || historyError) && <button className="subtle" onClick={() => void loadHistory(nextBefore ?? undefined)}>
          {historyError ? "Retry loading history" : "Load earlier messages"}
        </button>}
      </div>}
      {emptyConversation && <section className="welcome">
        <div className="welcome-intro">
          <div className="welcome-icon"><DoorlineIcon name="home" /></div>
          <h1>What are you looking for?</h1>
          <p>Start with a city, a budget, or something your next home needs.</p>
        </div>
        {composerPanel}
        <div className="suggestions" role="group" aria-label="Suggested searches">
          {suggestedSearches.map(({ icon, label, prompt }) => <button key={label} type="button"
            disabled={dictating} onClick={() => { setDraft(prompt); composer.current?.focus(); }}>
            <DoorlineIcon name={icon} /> {label}
          </button>)}
        </div>
      </section>}
      {messages.map((message, index) => <div key={message.id} ref={index === 0 ? firstMessage : undefined} className={"message " + (message.role === "user" ? "mine" : "theirs")}>
        {message.role === "assistant" && <div className="assistant-identity">
          <span><DoorlineIcon name="home" /></span><strong>Doorline</strong>
        </div>}
        {message.role === "assistant" ? <AssistantReply body={message.body} /> : <p>{message.body}</p>}
        {message.audio && <audio controls src={"data:audio/wav;base64," + message.audio} />}
        {message.cards && message.cards.length > 0 && <div className="cards">{message.cards.map(listing => <PropertyCard key={listing.id} listing={listing} open={() => open(listing)} />)}</div>}
      </div>)}
      {pendingMessage && <>
        <div className="message mine"><p>{pendingMessage}</p></div>
        <div className="reply-pending" role="status" aria-label="Doorline is preparing a reply">
          <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
        </div>
      </>}
      <div ref={end} />
    </div>
      </div>
    </div>
    <dialog ref={propertyDialog} className="workspace-dialog buyer-property-dialog" aria-labelledby="buyer-property-title"
      onCancel={event => { event.preventDefault(); if (!sendingViewing) setSelected(null); }}>
    {selected && <section className="buyer-property-details">
      <div className="line"><h2 id="buyer-property-title">{selected.details.title}</h2><button className="subtle" disabled={sendingViewing} onClick={() => { setSelected(null); setNotice(""); }}>Close</button></div>
      <p>{selected.details.locality}, {selected.details.city} · {money(selected.details.price)}{selected.details.market === "rent" && " / month"} · {propertyKind(selected.details)}{selected.details.price_negotiable && " · Negotiable"}</p>
      {selected.details.address && <p>{mapLink
        ? <a href={mapLink} target="_blank" rel="noopener noreferrer">Open map</a>
        : selected.details.address}</p>}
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
          <button className="subtle" disabled={busy} onClick={() => { setSelected(null); onViewings(); }}>See in My viewings</button>
        </ViewingCard>
      </div>}
      {callback && <form className="confirm" onSubmit={event => {
        event.preventDefault();
        void run(async () => { await api("/enquiries", { listing: selected.id, question: question.trim(), consent: true }); setNotice("Your callback request is in the property owner’s inbox."); setQuestion(""); setCallback(false); });
      }}><label>Your question<input required minLength={3} maxLength={1000} value={question} onChange={e => setQuestion(e.target.value)} /></label>
        <p>Send your question and share {phone} with the owner of {selected.details.title}.</p>
        <button className="primary" disabled={busy || question.trim().length < 3}>Request owner callback</button></form>}
      {notice && <p role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>}
    </dialog>
    {!emptyConversation && composerPanel}
  </main>;
}
