import type { PropertyMedia } from "./property-media";

export type Account = { phone: string; full_name?: string | null; email?: string | null; role: "customer" | "owner" | "admin"; token: string };
export type Details = {
  title: string; city: string; locality: string; address: string; market: string;
  price: number; bhk: number; deposit?: number | null; area?: number | null;
  property_type?: "home" | "land" | null; price_negotiable?: boolean | null;
  home_style?: string | null; furnishing?: string | null; parking?: string | null; available_from?: string | null;
  apartment_name?: string | null; floors?: number[]; lift_available?: boolean | null;
  monthly_maintenance?: number | null; minimum_lease_months?: number | null; pets_allowed?: boolean | null;
  plot_use?: string | null; plot_dimensions?: string; road_width_ft?: number | null; approval_details?: string;
  facing?: string; amenities?: string; description?: string; photo?: string; aliases?: string; media?: PropertyMedia[];
};
export type Listing = { id: number; details: Details; viewers?: number; published?: boolean; slots?: Slot[]; owner?: string };
export type Slot = { id: number; starts_at: string; listing?: number };
export type Booking = { id: number; customer: string; starts_at: string; status: string; title: string; proposed_at?: string };
export type Reply = { text: string; cards: Listing[]; slots: Slot[]; message_ids: { user: number; assistant: number }; audio?: string };
export type Requester = <T>(path: string, body?: object, method?: string, signal?: AbortSignal) => Promise<T>;

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function requester(token = ""): Requester {
  return async <T,>(path: string, body?: object, method?: string, signal?: AbortSignal) => {
    const headers = new Headers();
    if (token) headers.set("Authorization", "Bearer " + token);
    if (body && !(body instanceof FormData) && !(body instanceof Blob)) headers.set("Content-Type", "application/json");
    const response = await fetch((process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000") + path, {
      method: method || (body ? "POST" : "GET"), headers, signal,
      body: body instanceof FormData || body instanceof Blob ? body : body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 204) return undefined as T;
    const contentType = response.headers.get("content-type") ?? "";
    if (response.ok && /^(image|video)\//.test(contentType)) return await response.blob() as T;
    const value = await response.json();
    if (!response.ok) throw new ApiError(response.status, typeof value.detail === "string" ? value.detail : "Please check the information and try again.");
    return value as T;
  };
}

export function money(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export function date(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value));
}

export function status(value: string) {
  return value === "pending" ? "Pending owner approval" : value.charAt(0).toUpperCase() + value.slice(1);
}
