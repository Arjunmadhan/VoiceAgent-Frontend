import { useEffect, useRef, useState } from "react";

function buyerReply(body: string) {
  return body
    .replace(/^ {0,3}#{1,6} +/gm, "")
    .replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__|\x60([^\x60\n]+)\x60/g,
      (_, bold, underline, code) => bold ?? underline ?? code)
    .replace(/\brent or sale\b/gi, match => match[0] === "R" ? "Rent or buy" : "rent or buy")
    .trim();
}

export function AssistantReply({ body }: { body: string }) {
  const [copyState, setCopyState] = useState<"ready" | "copied" | "failed">("ready");
  const resetTimer = useRef<number | undefined>(undefined);
  const text = buyerReply(body);
  const copied = copyState === "copied";

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function copyReply() {
    window.clearTimeout(resetTimer.current);
    try {
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
      resetTimer.current = window.setTimeout(() => setCopyState("ready"), 1600);
    } catch {
      setCopyState("failed");
    }
  }

  return <div className="assistant-reply">
    <p className="assistant-reply-text" dir="auto">{text}</p>
    <div className="assistant-reply-actions">
      <button className="reply-copy" type="button" aria-label={copied ? "Reply copied" : "Copy reply"}
        title="Copy reply" onClick={() => void copyReply()}>
        <span className={copied ? "reply-copy-check" : "reply-copy-icon"} aria-hidden="true" />
      </button>
      {copyState === "failed" && <span role="status">Couldn’t copy the reply</span>}
    </div>
  </div>;
}
