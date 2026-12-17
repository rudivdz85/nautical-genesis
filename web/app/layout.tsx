import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Gentium_Plus } from "next/font/google";
import { Nav } from "@/components/nav";
import { PlayerBar } from "@/components/player-bar";
import "./globals.css";

const ui = Atkinson_Hyperlegible_Next({ variable: "--font-ui", subsets: ["latin"] });
const script = Gentium_Plus({ variable: "--font-gentium", subsets: ["latin", "latin-ext"], weight: "400" });

export const metadata: Metadata = {
  title: { default: "Nautical Genesis", template: "%s, Nautical Genesis" },
  description: "Turn scripts into natural speech on your own Mac.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${script.variable} antialiased`}>
      <body className="grid h-dvh grid-rows-[auto_1fr_auto] font-sans md:grid-cols-[14rem_1fr] md:grid-rows-[1fr_auto]">
        <Nav />
        <main className="min-h-0 scroll-pb-28 overflow-y-auto lg:scroll-pb-0">{children}</main>
        <PlayerBar />
      </body>
    </html>
  );
}
