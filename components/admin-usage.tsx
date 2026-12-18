import { useEffect, useState } from "react";
import { date, type Requester } from "../lib/client";

type UsageMeter = {
  provider: string; service: string; model: string; input_tokens: number | null; cached_tokens: number | null;
  output_tokens: number | null; units: number | null; estimate_inr: number | null;
};
type UsageTotal = UsageMeter & { calls: number; unpriced: number };
type UsageCall = UsageMeter & { turn?: string; created?: string; rate_version?: string };
type Usage = { totals: UsageTotal[]; calls: UsageCall[] };

const providers: Record<string, string> = { gemini: "Gemini", sarvam: "Sarvam" };
const services: Record<string, string> = { LLM: "Chat", STT: "Speech to text", TTS: "Text to speech", Embedding: "Embedding" };

function providerName(key: string) {
  return providers[key] ?? key;
}

function serviceName(key: string) {
  return services[key] ?? key;
}

function cost(value: number | null) {
  return value === null ? "No estimate" : "₹" + Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2, maximumFractionDigits: 8,
  });
}

function count(value: number) {
  return Number(value).toLocaleString("en-IN");
}

function readout(item: UsageMeter) {
  const facts: { label: string; value: string }[] = [];
  if (item.input_tokens !== null) facts.push({ label: "Input tokens", value: count(item.input_tokens) });
  if (item.cached_tokens !== null) facts.push({ label: "Cached input", value: count(item.cached_tokens) });
  if (item.output_tokens !== null) facts.push({ label: "Output tokens", value: count(item.output_tokens) });
  if (item.input_tokens !== null && item.output_tokens !== null) {
    facts.push({ label: "Total tokens", value: count(Number(item.input_tokens) + Number(item.output_tokens)) });
  }
  if (item.units !== null) facts.push({ label: "Voice units", value: count(item.units) + (item.service === "STT" ? " seconds" : " characters") });
  return facts;
}

function Readout({ facts }: { facts: { label: string; value: string }[] }) {
  return facts.length > 0 && <dl className="usage-readout">
    {facts.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
  </dl>;
}

export function AdminUsage({ api }: { api: Requester }) {
  const [days, setDays] = useState(30);
  const [provider, setProvider] = useState("");
  const [limit, setLimit] = useState(10);
  const [result, setResult] = useState<{ days: number; data?: Usage; error?: string }>();
  const current = result?.days === days ? result : undefined;

  useEffect(() => {
    const controller = new AbortController();
    api<Usage>("/admin/usage?days=" + days, undefined, "GET", controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ days, data }); })
      .catch(reason => { if (!controller.signal.aborted) setResult({ days, error: reason.message }); });
    return () => controller.abort();
  }, [api, days]);

  const usage = current?.data;
  const allTotals = usage?.totals ?? [];
  const providerOptions = [...new Set(allTotals.map(item => item.provider))];
  const selectedProvider = providerOptions.includes(provider) ? provider : "";
  const totals = allTotals.filter(item => !selectedProvider || item.provider === selectedProvider);
  const recent = (usage?.calls ?? []).filter(item => !selectedProvider || item.provider === selectedProvider);
  const priced = totals.filter(item => item.estimate_inr !== null);
  const unpriced = totals.reduce((sum, item) => sum + Number(item.unpriced), 0);
  const calls = totals.reduce((sum, item) => sum + Number(item.calls), 0);
  const estimated = priced.length ? priced.reduce((sum, item) => sum + Number(item.estimate_inr), 0) : null;

  return <>
    <div className="usage-filters">
      <label>Period<select aria-label="Period" value={days} onChange={event => {
        setResult(undefined);
        setDays(Number(event.target.value));
        setLimit(10);
      }}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label>
      <label>Provider<select aria-label="Provider" value={selectedProvider} disabled={!providerOptions.length} onChange={event => {
        setProvider(event.target.value);
        setLimit(10);
      }}>
        <option value="">All providers</option>
        {providerOptions.map(key => <option key={key} value={key}>{providerName(key)}</option>)}
      </select></label>
    </div>
    {!current && <p className="admin-empty" role="status">Loading usage…</p>}
    {current?.error && <p className="admin-empty error" role="alert">{current.error}</p>}
    {usage && <>
      <section className="usage-metrics" aria-label="Usage totals">
        <div className="usage-metric"><span>Provider calls</span><strong>{count(calls)}</strong><small>Chat, embeddings, and voice</small></div>
        <div className="usage-metric"><span>Measured tokens</span><strong>{count(totals.reduce((sum, item) => sum + Number(item.input_tokens ?? 0) + Number(item.output_tokens ?? 0), 0))}</strong>
          <small>Input and output · cached tokens included in input</small></div>
        <div className="usage-metric">
          <span>Estimated spend</span><strong>{cost(estimated)}</strong>
          <small>{unpriced > 0 ? `${count(unpriced)} calls excluded from this estimate` : "Based on configured provider rates"}</small>
        </div>
      </section>
      <section className="usage-section" aria-labelledby="usage-models">
        <h2 id="usage-models">Usage by model</h2>
        {totals.length === 0 && <p className="admin-empty">No usage recorded for this period.</p>}
        <div className="usage-models">
          {totals.map(item => <article key={JSON.stringify([item.provider, item.service, item.model])} className="usage-model">
            <header>
              <div><p className="usage-provider">{providerName(item.provider)} · {serviceName(item.service)}</p><h3>{item.model}</h3></div>
              <strong>{cost(item.estimate_inr)}</strong>
            </header>
            <progress className="usage-share" aria-label={item.model + " share of calls"} value={Number(item.calls)} max={Math.max(1, calls)} />
            <Readout facts={[{ label: "Calls", value: count(item.calls) }, ...readout(item)]} />
          </article>)}
        </div>
      </section>
      <section className="usage-section" aria-labelledby="usage-calls">
        <div className="usage-section-heading"><h2 id="usage-calls">Recent calls</h2>
          {recent.length > 0 && <p>Showing {Math.min(limit, recent.length)} of {recent.length} recent calls</p>}</div>
        {recent.length === 0 && <p className="admin-empty">No recent calls for this selection.</p>}
        {recent.length > 0 && <div className="usage-calls">
          {recent.slice(0, limit).map((item, index) => <details key={JSON.stringify([selectedProvider, days, item.created, item.turn, index])} className="usage-call">
            <summary>
              <span className="usage-call-name"><strong>{providerName(item.provider)} · {serviceName(item.service)}</strong><small>{item.model}</small></span>
              <time dateTime={item.created}>{item.created ? date(item.created) : "Time unavailable"}</time>
              <strong>{cost(item.estimate_inr)}</strong>
              <span className="usage-expand" aria-hidden="true">⌄</span>
            </summary>
            <Readout facts={[
              ...readout(item),
              ...(item.turn ? [{ label: "Chat turn", value: item.turn }] : []),
              ...(item.rate_version ? [{ label: "Rate version", value: item.rate_version }] : []),
            ]} />
          </details>)}
        </div>}
        {recent.length > limit && <button className="usage-more" onClick={() => setLimit(current => current + 10)}>Show more calls</button>}
      </section>
    </>}
  </>;
}
