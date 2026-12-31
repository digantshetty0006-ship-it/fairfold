import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fairfold — AI Governance",
  description:
    "Register AI systems, assess four areas of risk and follow mitigation work.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
