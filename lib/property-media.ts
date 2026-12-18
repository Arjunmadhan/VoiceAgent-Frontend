export type PropertyMedia = { id: string; filename: string; content_type: string; size: number };

export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/webm";

export function propertyMediaUrl(id: string) {
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000") + "/listing-media/" + id;
}

export function validatePropertyMedia(items: { content_type: string; size: number }[]) {
  if (items.some(item => !MEDIA_ACCEPT.split(",").includes(item.content_type))) {
    return "Choose JPG, PNG, WebP, MP4 or WebM files.";
  }
  if (items.filter(item => item.content_type.startsWith("image/")).length > 13) return "Add up to 13 images.";
  if (items.filter(item => item.content_type.startsWith("video/")).length > 2) return "Add up to 2 videos.";
  if (items.reduce((total, item) => total + item.size, 0) > 20_000_000) return "Media must total 20 MB or less.";
  return "";
}
