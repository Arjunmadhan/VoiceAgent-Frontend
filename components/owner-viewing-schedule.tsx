import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { date } from "../lib/client";
import type { Listing, Requester } from "../lib/client";
import { fromIndianLocal, indiaToday, nextIndianMinute } from "../lib/india-time";
import { useAction } from "../lib/use-action";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function OwnerViewingSchedule({ listing, api, refresh }: {
  listing: Listing;
  api: Requester;
  refresh: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = "viewing-schedule-title-" + listing.id;
  const [mode, setMode] = useState("once");
  const [minimum, setMinimum] = useState(nextIndianMinute);
  const [firstDate, setFirstDate] = useState("");
  const [notice, setNotice] = useState("");
  const { error, setError, busy, run } = useAction();
  const path = "/owner/listings/" + listing.id;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const get = (field: string) => String(data.get(field) ?? "");
    setNotice("");
    if (mode === "once") {
      const start = fromIndianLocal(get("slot"));
      if (!Number.isFinite(start.getTime()) || start.getTime() <= Date.now()) {
        setMinimum(nextIndianMinute());
        setError("Choose a future viewing time.");
        return;
      }
      void run(async () => {
        await api(path + "/slots", { starts_at: start.toISOString() });
        form.reset();
        setNotice("Viewing time added.");
        await refresh();
      });
      return;
    }
    const days = data.getAll("weekday").map(Number);
    if (!days.length || firstDate < indiaToday()) {
      setError("Choose at least one day and a date range starting today or later.");
      return;
    }
    void run(async () => {
      const result = await api<{ created: number; skipped: number }>(path + "/viewing-schedule", {
        first_date: firstDate,
        last_date: get("last_date"),
        opens_at: get("opens_at"),
        closes_at: get("closes_at"),
        interval_minutes: Number(get("interval_minutes")),
        weekdays: days,
      });
      setNotice(`${result.created} viewing times added.${result.skipped ? ` ${result.skipped} duplicate or elapsed times skipped.` : ""}`);
      await refresh();
    });
  }

  return <div className="owner-availability">
    <button type="button" className="owner-schedule-trigger" aria-haspopup="dialog" onClick={() => {
      setMinimum(nextIndianMinute());
      dialog.current?.showModal();
    }}>Viewing times <span>{listing.slots?.length ?? 0}</span></button>
    <dialog ref={dialog} className="owner-editor-dialog owner-schedule-dialog" aria-labelledby={titleId}
      onCancel={event => { if (busy) event.preventDefault(); }}>
      <header className="owner-editor-heading">
        <div><h2 id={titleId}>Viewing times</h2><p>{listing.details.title}</p></div>
        <button type="button" aria-label="Close viewing times" disabled={busy} onClick={() => dialog.current?.close()}>×</button>
      </header>
      <div className="owner-schedule-content">
        <form onSubmit={submit} onFocus={() => setMinimum(nextIndianMinute())}>
      <label>Schedule type<select value={mode} onChange={event => {
        setMode(event.target.value);
        setError("");
        setNotice("");
      }}>
        <option value="once">One date and time</option>
        <option value="repeat">Repeat a time window</option>
      </select></label>
      {mode === "once" ? <label>Date and time (IST)<input type="datetime-local" name="slot" required min={minimum} /></label> :
        <div className="schedule-grid">
          <label>First date<input type="date" required min={minimum.slice(0, 10)} value={firstDate}
            onChange={event => setFirstDate(event.target.value)} /></label>
          <label>Last date<input name="last_date" type="date" required min={firstDate || minimum.slice(0, 10)} /></label>
          <label>From (IST)<input name="opens_at" type="time" required defaultValue="11:00" /></label>
          <label>To (IST)<input name="closes_at" type="time" required defaultValue="17:00" /></label>
          <fieldset className="schedule-weekdays">
            <legend>Repeat on</legend>
            {weekdays.map((day, index) => <label key={day}><input type="checkbox" name="weekday" value={index} defaultChecked />{day}</label>)}
          </fieldset>
          <label className="schedule-interval">Slot length<select name="interval_minutes" defaultValue="30">
            <option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option>
          </select></label>
        </div>}
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <button className="primary" disabled={busy}>{busy ? "Saving…" : mode === "once" ? "Add viewing time" : "Add viewing schedule"}</button>
    </form>
    {!!listing.slots?.length && <ul className="owner-viewing-times" aria-label="Upcoming viewing times">
      {listing.slots.map(slot => <li className="line" key={slot.id}>
        <span>{date(slot.starts_at)}</span>
        <button disabled={busy} onClick={() => void run(async () => {
          setNotice("");
          await api("/owner/slots/" + slot.id, undefined, "DELETE");
          setNotice("Viewing time removed.");
          await refresh();
        })}>Remove</button>
      </li>)}
    </ul>}
      </div>
    </dialog>
  </div>;
}
