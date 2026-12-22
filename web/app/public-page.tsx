"use client";
import { PublicApp } from "../src/public";
import { Providers } from "./providers";
export function PublicPage() {
  return (
    <Providers>
      <PublicApp />
    </Providers>
  );
}
