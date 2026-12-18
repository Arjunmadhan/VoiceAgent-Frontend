import { useCallback, useEffect, useRef, useState } from "react";
import { Requester } from "../lib/client";
import { Chat } from "./chat";
import { BuyerViewings } from "./buyer-viewings";
import { DoorlineIcon } from "./doorline-icon";
import { WorkspaceFrame, type WorkspaceProfile } from "./workspace-frame";

type Conversation = { id: number; title: string; pinned: boolean };

export function ChatWorkspace({ api, profile }: { api: Requester; profile: WorkspaceProfile }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const selectionKey = "doorline:active-chat:" + profile.account.phone;
  const [selected, setSelected] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    const id = Number(sessionStorage.getItem(selectionKey));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  });
  const [draftVersion, setDraftVersion] = useState(0);
  const currentDraft = useRef(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<Conversation | null>(null);
  const [showViewings, setShowViewings] = useState(false);
  const requestVersion = useRef(0);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const active = conversations.find(item => item.id === selected);

  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const items = await api<Conversation[]>("/chat/conversations");
      if (version !== requestVersion.current) return;
      setConversations(items);
      setSelected(current => items.some(item => item.id === current) ? current : null);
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
    if (loading) return;
    if (selected === null) sessionStorage.removeItem(selectionKey);
    else sessionStorage.setItem(selectionKey, String(selected));
  }, [loading, selected, selectionKey]);

  useEffect(() => {
    if (deleting) deleteDialog.current?.showModal();
    else deleteDialog.current?.close();
  }, [deleting]);

  function select(id: number) {
    setSelected(id);
    setShowViewings(false);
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

  function discover() {
    currentDraft.current += 1;
    setDraftVersion(currentDraft.current);
    setSelected(null);
    setShowViewings(false);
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
    return <div className="thread-row" key={item.id} data-active={!showViewings && item.id === selected}>
      <button data-workspace-nav className="thread-name" aria-current={!showViewings && item.id === selected ? "page" : undefined}
        onClick={() => select(item.id)} title={item.title}>
        <DoorlineIcon name={item.pinned ? "pin" : "chat"} />
        <span>{item.title}</span>
      </button>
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

  const title = showViewings ? "My viewings" : active?.title ?? (loading && selected !== null ? "Loading chat…" : "Discover");
  return <WorkspaceFrame profile={profile} title={title} navigation={<>
    <div className="workspace-navigation">
      <button data-workspace-nav className="new-conversation" disabled={saving || loading} onClick={discover}>
        <DoorlineIcon name="plus" /> New chat
      </button>
      <h2>Buyer workspace</h2>
      <nav aria-label="Buyer modules">
        <button data-workspace-nav type="button" aria-current={!showViewings && selected === null ? "page" : undefined} onClick={discover}>
          <DoorlineIcon name="spark" /> Discover
        </button>
        <button data-workspace-nav type="button" aria-current={showViewings ? "page" : undefined} onClick={() => setShowViewings(true)}>
          <DoorlineIcon name="calendar" /> My viewings
        </button>
      </nav>
    </div>
      {loading && <p role="status">Loading chats…</p>}
      {error && <div role="alert"><p className="error">{error}</p><button className="subtle" onClick={() => void refresh()}>Refresh chats</button></div>}
      {conversations.some(item => item.pinned) && <section className="thread-group" aria-label="Pinned chats">
        <h3>Pinned</h3>{conversations.filter(item => item.pinned).map(renderConversation)}
      </section>}
      {conversations.some(item => !item.pinned) && <section className="thread-group" aria-label="Recent chats">
        <h3>Recent</h3>{conversations.filter(item => !item.pinned).map(renderConversation)}
      </section>}
    </>}>
    {showViewings && <BuyerViewings api={api} />}
    {!loading && (selected === null || active) && <div className="workspace-chat" hidden={showViewings}>
      <Chat key={selected ?? "draft-" + draftVersion} api={api} phone={profile.account.phone} conversationId={active?.id ?? null}
        onViewings={() => setShowViewings(true)} onMessage={id => {
          if (selected === null && draftVersion === currentDraft.current) {
            setSelected(current => current ?? id);
          }
          void refresh();
        }} />
    </div>}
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
  </WorkspaceFrame>;
}
