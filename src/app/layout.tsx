import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VoiceScribe — From Voice to Viral Subtitles",
  description:
    "Open-source AI audio suite: voiceover studio, audio cleaner & merger, audio-to-SRT transcription (Groq Whisper, Gemini), live sync preview, and SRT transformer for Reels & Shorts.",
  icons: {
    icon: "/favicon.svg",
  },
};

// Apply saved theme before paint to avoid a light/dark flash on load
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('voicescribe.theme.v1');var d=t!=='light';document.documentElement.setAttribute('data-theme',d?'dark':'light');document.documentElement.classList.toggle('dark',d);}catch(e){document.documentElement.setAttribute('data-theme','dark');document.documentElement.classList.add('dark');}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#faf7f2] dark:bg-[#0f131a] text-slate-900 dark:text-slate-100">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
