import { useCallback, useEffect, useRef, useState } from "react";
import { Requester } from "../lib/client";
import { Chat } from "./chat";

type Conversation = { id: number; title: string; pinned: boolean };

export function ChatWorkspace({ api, phone }: { api: Requester; phone: string }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<Conversation | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const requestVersion = useRef(0);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const active = conversations.find(item => item.id === selected);

  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const items = await api<Conversation[]>("/chat/conversations");
      if (version !== requestVersion.current) return;
      setConversations(items);
      setSelected(current => items.some(item => item.id === current) ? current : items[0]?.id ?? null);
      setError("");
    } catch {
      if (version === requestVersion.current) setError("Couldn’t load your conversations.");
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refresh();
    return () => { requestVersion.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (deleting) deleteDialog.current?.showModal();
    else deleteDialog.current?.close();
  }, [deleting]);

  function select(id: number) {
    setSelected(id);
    setSidebarOpen(false);
  }

  async function changeConversation(action: () => Promise<void>) {
    setSaving(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t update the conversation.");
    } finally {
      setSaving(false);
    }
  }

  function create() {
    void changeConversation(async () => {
      const item = await api<Conversation>("/chat/conversations", {});
      requestVersion.current += 1;
      setConversations(current => [item, ...current]);
      select(item.id);
      await refresh();
    });
  }

  function pin(item: Conversation) {
    void changeConversation(async () => {
      await api<Conversation>("/chat/conversations/" + item.id, { pinned: !item.pinned }, "PATCH");
      await refresh();
    });
  }

  function remove(item: Conversation) {
    void changeConversation(async () => {
      await api<void>("/chat/conversations/" + item.id, undefined, "DELETE");
      setDeleting(null);
      await refresh();
    });
  }

  function renderConversation(item: Conversation) {
    return <div className="thread-row" key={item.id} data-active={item.id === selected}>
      <button className="thread-name" aria-current={item.id === selected ? "true" : undefined}
        onClick={() => select(item.id)} title={item.title}>{item.title}</button>
      <details className="thread-actions">
        <summary aria-label={"Options for " + item.title}>⋯</summary>
        <div>
          <button disabled={saving} onClick={event => {
            event.currentTarget.closest("details")?.removeAttribute("open");
            pin(item);
          }}>{item.pinned ? "Unpin chat" : "Pin chat"}</button>
          <button disabled={saving} onClick={event => {
            event.currentTarget.closest("details")?.removeAttribute("open");
            setDeleting(item);
          }}>Delete chat</button>
        </div>
      </details>
    </div>;
  }

  return <div className="search-workspace">
    <button className="subtle workspace-toggle" aria-expanded={sidebarOpen} aria-controls="conversation-sidebar"
      onClick={() => setSidebarOpen(open => !open)}>{sidebarOpen ? "Hide chats" : "Show chats"}</button>
    <aside id="conversation-sidebar" className={"conversation-sidebar" + (sidebarOpen ? " sidebar-open" : "")}>
      <div className="sidebar-title"><span aria-hidden="true">⌂</span><h2>Your searches</h2></div>
      <button className="primary new-conversation" disabled={saving || loading} onClick={create}>＋ New chat</button>
      {loading && <p role="status">Loading chats…</p>}
      {error && <div role="alert"><p className="error">{error}</p><button className="subtle" onClick={() => void refresh()}>Refresh chats</button></div>}
      {conversations.some(item => item.pinned) && <section className="thread-group" aria-label="Pinned chats">
        <h3>Pinned</h3>{conversations.filter(item => item.pinned).map(renderConversation)}
      </section>}
      {conversations.some(item => !item.pinned) && <section className="thread-group" aria-label="Recent chats">
        <h3>Recent</h3>{conversations.filter(item => !item.pinned).map(renderConversation)}
      </section>}
    </aside>
    {active ? <Chat key={active.id} api={api} phone={phone} conversationId={active.id}
      title={active.title} onMessage={() => void refresh()} /> : <main className="workspace-welcome">
      <div aria-hidden="true" className="welcome-icon">⌂</div>
      <h1>Find a place to call home.</h1>
      <p>Search by voice or text, compare listings, and request a viewing.</p>
      <button className="primary" disabled={saving || loading} onClick={create}>Start a property search</button>
    </main>}
    <dialog ref={deleteDialog} className="thread-confirm panel"
      aria-labelledby="delete-chat-title" aria-describedby="delete-chat-description"
      onCancel={event => {
        event.preventDefault();
        if (!saving) setDeleting(null);
      }}>
      {deleting && <>
        <h2 id="delete-chat-title">Delete this chat?</h2>
        <p id="delete-chat-description">The messages in “{deleting.title}” will be permanently deleted.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button autoFocus disabled={saving} onClick={() => setDeleting(null)}>Cancel</button>
          <button className="delete-conversation" disabled={saving} onClick={() => remove(deleting)}>
            {saving ? "Deleting…" : "Delete chat"}
          </button>
        </div>
      </>}
    </dialog>
  </div>;
}
