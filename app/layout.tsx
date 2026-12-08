import type { Metadata } from "next";
import { APP_NAME } from "@/src/lib/hubs";
import "./globals.css";

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Academic, cohort and assessment management across innovation hubs.",
  applicationName: APP_NAME,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
