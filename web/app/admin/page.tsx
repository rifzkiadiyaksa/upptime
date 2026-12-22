import type { Metadata } from "next";
import { AdminPage } from "./admin-page";
export const metadata: Metadata = {
  title: "Trust — Administration",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <AdminPage />;
}
