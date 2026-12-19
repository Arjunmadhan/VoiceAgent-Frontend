import type { Details } from "./client";
import { money } from "./client";

export function isLand(details: Details) {
  return details.property_type === "land" || (details.property_type == null && details.bhk === 0);
}

export function propertyKind(details: Details) {
  if (isLand(details)) return "Land";
  return details.bhk === 0 ? "Studio" : `${details.bhk} BHK`;
}

const labels: Record<string, string> = {
  apartment: "Apartment", independent_house: "Independent house", villa: "Villa", duplex: "Duplex",
  unfurnished: "Unfurnished", semi_furnished: "Semi-furnished", fully_furnished: "Fully furnished",
  none: "No parking", two_wheeler: "Two-wheeler parking", car: "Car parking", both: "Car and two-wheeler parking",
  residential: "Residential plot", commercial: "Commercial plot", agricultural: "Agricultural land", other: "Other use",
};

export function propertyMapLink(address: string) {
  try {
    const url = new URL(address);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export function propertyFloorLabel(details: Details) {
  return details.floors?.map(floor => floor === 0 ? "Ground floor" : `Floor ${floor}`).join(" · ");
}

export function propertyFacts(details: Details) {
  const facts: string[] = [];
  if (details.area != null) facts.push(`${details.area} sq ft`);
  if (details.facing) facts.push(`${details.facing} facing`);
  if (isLand(details)) {
    if (details.plot_use) facts.push(labels[details.plot_use]);
    if (details.plot_dimensions) facts.push(details.plot_dimensions);
    if (details.road_width_ft != null) facts.push(`${details.road_width_ft} ft access road`);
    if (details.approval_details) facts.push(`Owner-reported approvals · ${details.approval_details}`);
  } else {
    for (const value of [details.home_style, details.furnishing, details.parking]) {
      if (value) facts.push(labels[value]);
    }
    if (details.apartment_name) facts.push(details.apartment_name);
    const floors = propertyFloorLabel(details);
    if (floors) facts.push(floors);
    if (details.lift_available != null) facts.push(details.lift_available ? "Lift available" : "No lift");
    if (details.available_from) {
      const day = new Date(details.available_from + "T00:00:00Z");
      if (Number.isFinite(day.getTime())) {
        const formatted = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(day);
        facts.push(`${details.market === "rent" ? "Available" : "Possession"} from ${formatted}`);
      }
    }
  }
  if (details.market === "rent") {
    if (details.deposit != null) facts.push(`${money(details.deposit)} deposit`);
    if (details.monthly_maintenance != null) facts.push(`${money(details.monthly_maintenance)} maintenance / month`);
    if (details.minimum_lease_months != null) facts.push(`${details.minimum_lease_months}-month minimum lease`);
    if (details.pets_allowed != null) facts.push(details.pets_allowed ? "Pets allowed" : "No pets");
  }
  if (details.amenities) facts.push(details.amenities);
  return Array.from(new Set(facts.filter(Boolean)));
}
