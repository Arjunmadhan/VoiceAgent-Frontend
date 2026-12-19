import { useState } from "react";
import type { Details } from "../lib/client";

const optionalFields = {
  home_style: [["apartment", "Apartment"], ["independent_house", "Independent house"], ["villa", "Villa"], ["duplex", "Duplex"]],
  furnishing: [["unfurnished", "Unfurnished"], ["semi_furnished", "Semi-furnished"], ["fully_furnished", "Fully furnished"]],
  parking: [["none", "No parking"], ["two_wheeler", "Two-wheeler"], ["car", "Car"], ["both", "Car and two-wheeler"]],
  plot_use: [["residential", "Residential"], ["commercial", "Commercial"], ["agricultural", "Agricultural"], ["other", "Other"]],
};

const examples = {
  rent: { title: "2 BHK apartment for rent in KK Nagar", price: "18000", area: "950",
    features: "Balcony, lift, covered parking", description: "Second-floor apartment with a balcony, near the bus stop." },
  sale: { title: "3 BHK independent house in Vadavalli", price: "7500000", area: "1450",
    features: "Covered car parking, terrace, well", description: "Two-storey home with a private terrace and covered parking." },
  land: { title: "Residential plot in Guduvanchery", price: "3500000", area: "1500",
    features: "Corner plot, paved road access", description: "30 ft × 50 ft corner plot with access from a paved road." },
};

const optionPrompts = {
  home_style: "Select a home type",
  furnishing: "Select furnishing",
  parking: "Select parking",
  plot_use: "Select a plot use",
};

function Options({ name, value, onChange }: { name: keyof typeof optionalFields; value?: string | null; onChange?: (value: string) => void }) {
  return <select name={name} defaultValue={value ?? ""} onChange={event => onChange?.(event.target.value)}>
    <option value="">{optionPrompts[name]}</option>
    {optionalFields[name].map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </select>;
}

export function OwnerPropertyFields({ details }: { details?: Details }) {
  const [scenario, setScenario] = useState<keyof typeof examples>(
    details?.property_type === "land" || (details?.property_type == null && details?.bhk === 0)
      ? "land" : details?.market === "sale" ? "sale" : "rent",
  );
  const [homeStyle, setHomeStyle] = useState(details?.home_style ?? "");
  const example = examples[scenario];
  const isLand = scenario === "land";
  const isRental = scenario === "rent";
  const initialHome = details && (details.property_type === "home" || details.bhk > 0);

  return <>
    <label className="owner-listing-scenario">What are you listing?
      <select name="scenario" value={scenario} onChange={event => setScenario(event.target.value as keyof typeof examples)}>
        <option value="rent">Home for rent</option>
        <option value="sale">Home for sale</option>
        <option value="land">Land for sale</option>
      </select>
    </label>
    <label>Listing title<input autoFocus name="title" required maxLength={120} placeholder={example.title} defaultValue={details?.title} /></label>
    <label>City<input name="city" required maxLength={80} placeholder={isLand ? "e.g. Chennai" : "e.g. Coimbatore"} defaultValue={details?.city} /></label>
    <label>Locality<input name="locality" required maxLength={80} placeholder={isLand ? "e.g. Guduvanchery" : "e.g. Vadavalli"} defaultValue={details?.locality} /></label>
    <label>Address or map link<input name="address" required maxLength={1000} placeholder="Enter the street address or paste an HTTPS map link" defaultValue={details?.address} /></label>
    <label>{isRental ? "Monthly rent (₹)" : "Asking price (₹)"}<input name="price" type="number" required min={1} placeholder={example.price} defaultValue={details?.price} /></label>
    <label className="check"><input name="price_negotiable" type="checkbox" defaultChecked={details?.price_negotiable ?? false} /> Price is negotiable</label>
    <label>{isLand ? "Plot area (sq ft)" : "Area (sq ft)"}<input name="area" type="number" min={1} placeholder={example.area} defaultValue={details?.area ?? undefined} /></label>
    <label>Facing<input name="facing" placeholder="e.g. East" defaultValue={details?.facing} /></label>
    {isLand ? <>
      <label>Plot use<Options name="plot_use" value={details?.plot_use} /></label>
      <label>Plot dimensions<input name="plot_dimensions" maxLength={120} placeholder="e.g. 30 ft × 50 ft" defaultValue={details?.plot_dimensions} /></label>
      <label>Access road width (ft)<input name="road_width_ft" type="number" min={1} max={500} placeholder="24" defaultValue={details?.road_width_ft ?? undefined} /></label>
      <label>Owner-reported approvals<input name="approval_details" maxLength={250} placeholder="Approval authority and reference, if available" defaultValue={details?.approval_details} /></label>
    </> : <>
      <label>BHK (0 for studio)<input name="bhk" type="number" min={0} max={30} placeholder={isRental ? "2" : "3"} required defaultValue={initialHome ? details.bhk : undefined} /></label>
      <label>Home type<Options name="home_style" value={homeStyle} onChange={setHomeStyle} /></label>
      {homeStyle === "apartment" && <label>Apartment name<input name="apartment_name" required maxLength={120}
        placeholder="e.g. Lake View Apartments" defaultValue={details?.apartment_name ?? ""} /></label>}
      <label>{isRental ? "Floors for rent" : "Floors for sale"}
        <input name="floors" maxLength={80} pattern={"[0-9]{1,3}(, *[0-9]{1,3})*"}
          placeholder="e.g. 0, 1" defaultValue={details?.floors?.join(", ")} aria-describedby="listing-floor-help" />
        <small id="listing-floor-help">Use 0 for ground floor. Separate multiple floors with commas.</small>
      </label>
      <label>Lift available<select name="lift_available" defaultValue={details?.lift_available == null ? "" : String(details.lift_available)}>
        <option value="">Select if known</option><option value="true">Yes</option><option value="false">No</option>
      </select></label>
      <label>Furnishing<Options name="furnishing" value={details?.furnishing} /></label>
      <label>Parking<Options name="parking" value={details?.parking} /></label>
      <label>{isRental ? "Available from" : "Possession from"}<input name="available_from" type="date" defaultValue={details?.available_from ?? undefined} /></label>
    </>}
    {isRental && <>
      <label>Security deposit (₹)<input name="deposit" type="number" min={0} placeholder="54000" defaultValue={details?.deposit ?? undefined} /></label>
      <label>Monthly maintenance (₹)<input name="monthly_maintenance" type="number" min={0} placeholder="1500" defaultValue={details?.monthly_maintenance ?? undefined} /></label>
      <label>Minimum lease (months)<input name="minimum_lease_months" type="number" min={1} max={120} placeholder="11" defaultValue={details?.minimum_lease_months ?? undefined} /></label>
      <label>Pets allowed<select name="pets_allowed" defaultValue={details?.pets_allowed == null ? "" : String(details.pets_allowed)}>
        <option value="">Select if known</option><option value="true">Yes</option><option value="false">No</option>
      </select></label>
    </>}
    <label>{isLand ? "Site features" : "Amenities"}<input name="amenities" placeholder={example.features} defaultValue={details?.amenities} /></label>
    <label>Alternate place names<input name="aliases" placeholder={isLand ? "e.g. Guduvancheri" : "e.g. Kovai, Coimbatore"} defaultValue={details?.aliases} /></label>
    <label className="owner-editor-description">Property description<textarea name="description" maxLength={1500} rows={3} placeholder={example.description}
      defaultValue={details?.description} /></label>
  </>;
}
