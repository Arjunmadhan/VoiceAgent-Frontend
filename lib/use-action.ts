import { useState } from "react";

export function useAction() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    setError(""); setBusy(true);
    try { await action(); } catch (reason) { setError((reason as Error).message); } finally { setBusy(false); }
  }
  return { error, setError, busy, run };
}
