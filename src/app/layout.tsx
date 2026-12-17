import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Request Workflow",
  description: "A role-based request review workflow.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
