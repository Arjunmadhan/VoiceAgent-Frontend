import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Requester } from "../lib/client";
import { useAction } from "../lib/use-action";

type ContentKind = "base" | "prompt" | "faq";

const contentLabels = { base: "Built-in instructions", prompt: "Custom instructions", faq: "Knowledge base article" };
type Version = { id: number; title: string; kind: ContentKind; body: string; active: boolean };
type ContentWorkspace = { built_in_prompt: string; versions: Version[] };

export function AdminContent({ api }: { api: Requester }) {
  const [workspace, setWorkspace] = useState<ContentWorkspace>();
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState<ContentKind>("prompt");
  const [editing, setEditing] = useState<Version | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<{ version: number; text: string } | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const { error, setError, run, busy } = useAction();

  useEffect(() => {
    const controller = new AbortController();
    api<ContentWorkspace>("/admin/content/workspace", undefined, "GET", controller.signal)
      .then(result => { if (!controller.signal.aborted) setWorkspace(result); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, setError]);

  const liveBase = workspace?.versions.find(item => item.active && item.kind === "base");
  const livePrompt = workspace?.versions.find(item => item.active && item.kind === "prompt");
  const articles = workspace?.versions.filter(item => item.active && item.kind === "faq") ?? [];

  function openEditor(nextKind: ContentKind, version?: Version) {
    setKind(nextKind);
    setEditing(version ?? null);
    setTitle(version?.title ?? "");
    setBody(version?.body ?? (nextKind === "base" ? liveBase?.body ?? workspace?.built_in_prompt ?? "" : ""));
    setNotice("");
    setError("");
    editor.current?.focus();
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const publish = submitter instanceof HTMLButtonElement && submitter.value === "publish";
    const payload = { kind, title: kind === "faq" ? title.trim() : contentLabels[kind], body: body.trim(), publish };
    if (!payload.title || !payload.body) {
      setError("Enter a title and content.");
      return;
    }
    setNotice("");
    void run(async () => {
      const result = await api<{ id: number; active: boolean }>("/admin/content", payload);
      setNotice(result.active ? "Published. The new version is live." : "Draft saved.");
      setBody("");
      setTitle("");
      setEditing(null);
      setWorkspace(await api<ContentWorkspace>("/admin/content/workspace"));
    });
  }

  function importFile(file: File) {
    if (file.size > 5_000_000) {
      setError("Upload a document of 5 MB or less.");
      return;
    }
    setNotice("");
    void run(async () => {
      const document = await api<{ title: string; body: string }>(
        "/admin/content/import?filename=" + encodeURIComponent(file.name), file,
      );
      if (!editing && !title.trim()) setTitle(document.title);
      setBody(document.body);
      setNotice("Text imported. Review it before saving or publishing.");
      editor.current?.focus();
    });
  }

  return <div className="admin-content-workspace">
    {loading && <p className="admin-empty" role="status">Loading live content…</p>}
    {workspace && <div className="admin-content-live">
      <section className="panel" aria-labelledby="live-prompt">
        <div className="line"><h2 id="live-prompt">System prompt</h2>
          <button disabled={busy} onClick={() => openEditor("base", liveBase)}>Edit built-in instructions</button></div>
        <details className="admin-content-preview">
          <summary>Built-in instructions{liveBase ? ` · v${liveBase.id}` : " · Default"}</summary>
          <pre>{liveBase?.body ?? workspace.built_in_prompt}</pre>
        </details>
        <button className="admin-edit-custom" disabled={busy} onClick={() => openEditor("prompt", livePrompt)}>Edit custom instructions</button>
        {livePrompt ? <details className="admin-content-preview" open>
          <summary>Live custom instructions · v{livePrompt.id}</summary><pre>{livePrompt.body}</pre>
        </details> : <p>No custom instructions are published.</p>}
      </section>
      <section className="panel" aria-labelledby="live-articles">
        <div className="line"><h2 id="live-articles">Knowledge base</h2>
          <button disabled={busy} onClick={() => openEditor("faq")}>Add article</button></div>
        {articles.length === 0 && <p>No published articles yet.</p>}
        {articles.map(item => <details key={item.id} className="admin-content-preview">
          <summary>{item.title} · v{item.id}</summary>
          <p>{item.body}</p>
          <button disabled={busy} onClick={() => openEditor("faq", item)}>Edit article</button>
        </details>)}
      </section>
    </div>}
    {workspace && <form className="panel editor admin-content-editor" onSubmit={save}>
      <h2>{kind === "faq" ? editing?.title ?? "New knowledge base article" : contentLabels[kind]}</h2>
      <label>Content type<select value={kind} disabled={editing !== null || busy}
        onChange={event => openEditor(event.target.value as ContentKind)}>
        <option value="base">Built-in instructions</option><option value="prompt">Custom instructions</option><option value="faq">Knowledge base article</option>
      </select></label>
      {kind === "faq" && <label>Article title<input value={title} maxLength={120} required readOnly={editing !== null}
        onChange={event => setTitle(event.target.value)} /></label>}
      {kind === "faq" && <div className="admin-import">
        <label>Import a document<input type="file" accept=".docx,.pdf,.txt" disabled={busy}
          aria-describedby="knowledge-import-help" onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) importFile(file);
          }} /></label>
        <p id="knowledge-import-help">Word (.docx), PDF with selectable text, or .txt. Up to 5 MB and 60,000 characters. Import replaces the text in this editor.</p>
      </div>}
      <label>{kind === "faq" ? "Article content" : "Instructions"}
        <textarea ref={editor} required rows={7} maxLength={kind === "faq" ? 60000 : 12000}
          value={body} onChange={event => setBody(event.target.value)} /></label>
      {notice && <p className="admin-content-notice" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy} type="submit" value="draft">Save draft</button>
        <button className="primary" disabled={busy} type="submit" value="publish">Save and publish</button>
        {kind === "base" && <button type="button" className="subtle" disabled={busy}
          onClick={() => setBody(workspace.built_in_prompt)}>Load default instructions</button>}
        {editing && <button disabled={busy} type="button" className="subtle" onClick={() => openEditor(kind)}>Cancel editing</button>}
      </div>
    </form>}
    {!workspace && error && <p className="error" role="alert">{error}</p>}
    {!!workspace?.versions.length && <section className="admin-content-history">
      <h2>Version history</h2>
      {workspace.versions.map(item => <details className="panel version" key={item.id}>
        <summary>{item.kind === "faq" ? item.title : contentLabels[item.kind]} · v{item.id} · {item.active ? "Live" : "Inactive"}</summary>
        <p>{item.body}</p>
        <div className="actions">
          <button disabled={busy} onClick={() => openEditor(item.kind, item)}>Edit version</button>
          {!item.active && <button disabled={busy} onClick={() => void run(async () => {
            setNotice("");
            await api("/admin/content/" + item.id + "/publish", {});
            setNotice("Published. This version is live.");
            setWorkspace(await api<ContentWorkspace>("/admin/content/workspace"));
          })}>Publish this version</button>}
        </div>
        <form className="confirm" onSubmit={event => {
          event.preventDefault();
          const question = String(new FormData(event.currentTarget).get("question") ?? "").trim();
          void run(async () => {
            const result = await api<{ text: string }>("/admin/content/" + item.id + "/preview", { question });
            setPreview({ version: item.id, text: result.text });
          });
        }}>
          <label>Preview question<input required name="question" maxLength={3000} /></label>
          <button disabled={busy}>Test this version</button>
          {preview?.version === item.id && <p role="status">{preview.text}</p>}
        </form>
      </details>)}
    </section>}
  </div>;
}
