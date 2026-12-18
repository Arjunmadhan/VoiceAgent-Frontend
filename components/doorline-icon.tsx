const paths = {
  chevronRight: "m9 6 6 6-6 6",
  close: "m6 6 12 12M18 6 6 18",
  plus: "M12 5v14M5 12h14",
  pin: "M9 3h6l-1 5 2 4v2H8v-2l2-4-1-5Zm3 11v7",
  chat: "M4 4h16v12H9l-5 4V4Zm4 4h8m-8 4h5",
  home: "m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7",
  spark: "M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z",
  calendar: "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2",
  mic: "M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  send: "M12 20V4m-6 6 6-6 6 6",
} as const;

export function DoorlineIcon({ name }: { name: keyof typeof paths }) {
  return <svg className="doorline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}
