"use client";
import { AdminApp } from "../../src/admin-app";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "../providers";
export function AdminPage() {
  return (
    <Providers>
      <AdminApp />
      <Toaster />
    </Providers>
  );
}
