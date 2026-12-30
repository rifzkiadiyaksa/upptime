import CalendarAccent from "./calendar-accent";
import "./calendar.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../src/index.css";

export const metadata: Metadata = {
  title: "Trust — Service Status",
  description:
    "Current service availability, incidents and planned maintenance for Rifzki services.",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-US" suppressHydrationWarning>
      <body><CalendarAccent/>{children}</body>
    </html>
  );
}
