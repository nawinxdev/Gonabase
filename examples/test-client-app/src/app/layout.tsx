import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Test Client App — GoNaBase Integration",
  description: "Standalone Next.js app verifying GoNaBase SDK & Auth integration",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          background: "#09090b",
          color: "#f4f4f5",
        }}
      >
        {children}
      </body>
    </html>
  );
}
