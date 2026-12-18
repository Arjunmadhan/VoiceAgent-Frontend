import { useEffect, useRef, useState } from "react";
import type { Requester } from "../lib/client";
import type { PropertyMedia } from "../lib/property-media";

export type MediaPreview = PropertyMedia | File | { url: string };

export function OwnerMediaPreview({ media, api, close }: {
  media: MediaPreview; api: Requester; close: () => void;
}) {
  const [loaded, setLoaded] = useState<{ media: MediaPreview; source?: string; error?: string }>();
  const heading = useRef<HTMLHeadingElement>(null);
  const legacy = "url" in media;
  const local = media instanceof File;
  const name = legacy ? "Existing cover photo" : local ? media.name : media.filename;
  const video = !legacy && (local ? media.type : media.content_type).startsWith("video/");
  const result = loaded?.media === media ? loaded : undefined;
  const source = legacy ? media.url : result?.source;

  useEffect(() => {
    heading.current?.focus();
    if ("url" in media) return;
    const controller = new AbortController();
    let url: string | undefined;
    async function load() {
      try {
        const blob = media instanceof File ? media :
          await api<Blob>("/owner/listing-media/" + ("id" in media ? media.id : ""), undefined, "GET", controller.signal);
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setLoaded({ media, source: url });
      } catch {
        if (!controller.signal.aborted) setLoaded({ media, error: "Couldn’t load this preview." });
      }
    }
    void load();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, media]);

  return <figure className="owner-media-preview">
    <figcaption><h4 tabIndex={-1} ref={heading}>{name}</h4>
      <button type="button" onClick={close}>Close preview</button></figcaption>
    {result?.error && <p className="error" role="alert">{result.error}</p>}
    {!source && !result?.error && <p role="status">Loading preview…</p>}
    {source && (video ? <video key={source} src={source} controls playsInline preload="metadata" /> :
      <img src={source} alt={name} referrerPolicy="no-referrer" />)}
  </figure>;
}
