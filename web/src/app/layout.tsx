import type { Metadata } from "next";
import { Big_Shoulders, Archivo, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// next/font downloads these at build time and self-hosts them, so the
// exported site loads no font from the network at runtime.
// Big Shoulders carries an optical-size axis: at display sizes the browser
// picks its tight, condensed cut automatically.
const display = Big_Shoulders({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "variable",
  axes: ["opsz"],
});

// Loaded as one variable file: a weight list puts ";" in the font query,
// which this Turbopack's font resolver rejects.
const text = Archivo({
  variable: "--font-text",
  subsets: ["latin"],
  weight: "variable",
});

// Mono, confined to <code>/<pre> only (the shell commands and the capture),
// where a monospace face is correct and exempt from the two-face rule.
const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: "variable",
});

export const metadata: Metadata = {
  title: "Rally Race-Control",
  description:
    "An HTTP server, a private network, and the attack that breaks it. A CS411 Computer Networks project by Group 1.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
