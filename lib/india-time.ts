const INDIA_OFFSET_MS = (5 * 60 + 30) * 60_000;

export function indiaToday(now = Date.now()) {
  return new Date(now + INDIA_OFFSET_MS).toISOString().slice(0, 10);
}

export function nextIndianMinute(now = Date.now()) {
  const nextMinute = (Math.floor(now / 60_000) + 1) * 60_000;
  return new Date(nextMinute + INDIA_OFFSET_MS).toISOString().slice(0, 16);
}

export function fromIndianLocal(value: string) {
  return new Date(value + ":00+05:30");
}
