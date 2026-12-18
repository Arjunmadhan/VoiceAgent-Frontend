import { useState } from "react";
import type { Details } from "../lib/client";
import { propertyMediaUrl } from "../lib/property-media";

export function propertyCover(details: Details) {
  const image = details.media?.find(item => item.content_type.startsWith("image/"));
  return image ? propertyMediaUrl(image.id) : details.photo;
}

export function PropertyGallery({ details }: { details: Details }) {
  const media = (details.media ?? []).map(item => ({
    id: item.id, source: propertyMediaUrl(item.id), video: item.content_type.startsWith("video/"),
  }));
  if (details.photo && !media.some(item => !item.video)) media.unshift({ id: "cover", source: details.photo, video: false });
  const [selected, setSelected] = useState(() => media.find(item => !item.video)?.id ?? media[0]?.id);
  const current = media.find(item => item.id === selected) ?? media[0];
  if (!current) return null;

  let images = 0;
  let videos = 0;
  return <section className="property-gallery" aria-label="Property photos and videos">
    {current.video ? <video key={current.id} src={current.source} controls playsInline preload="metadata" />
      : <img src={current.source} alt={details.title} referrerPolicy="no-referrer" />}
    {media.length > 1 && <div className="property-gallery-options">
      {media.map(item => {
        const label = item.video ? "Video " + ++videos : "Photo " + ++images;
        return <button key={item.id} type="button" aria-pressed={item.id === current.id}
          onClick={() => setSelected(item.id)}>{label}</button>;
      })}
    </div>}
  </section>;
}
