import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Noto_Sans_Thai, Plus_Jakarta_Sans, Prompt } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jakarta",
});

const notoThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
  variable: "--font-noto-thai",
});

const prompt = Prompt({
  subsets: ["thai", "latin"],
  weight: ["600", "700"],
  variable: "--font-prompt",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "Bible Adventure — Sanctuary Core",
  description: "Bilingual Church Youth RPG & Physical Bible Companion",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FAF6EE",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${jakarta.variable} ${notoThai.variable} ${prompt.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-parchment text-ink antialiased">{children}</body>
    </html>
  );
}
