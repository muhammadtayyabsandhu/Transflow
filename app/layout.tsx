import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TransFlow | Transporter ledger",
  description: "Daily trips, supplier balances, and payments in one simple workspace.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
