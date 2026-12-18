import type { Metadata } from "next";
import "../styles/index.css";

export const metadata: Metadata = {
  title: "Doorline | Find your next home",
  icons: { icon: "/doorline-logo.png" },
  description: "Find a property and arrange a viewing by voice or text.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
