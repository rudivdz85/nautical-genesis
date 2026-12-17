"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [["/", "Scripts"], ["/voices", "Voices"], ["/pronunciation", "Pronunciation"], ["/history", "History"]] as const;

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="on-lapis flex flex-wrap items-center gap-1 bg-lapis-700 p-3 text-lapis-100 md:flex-col md:flex-nowrap md:items-stretch md:px-4 md:py-6">
      <p className="basis-full px-2 text-lg font-semibold text-white md:mb-6 md:basis-auto md:px-3">Nautical Genesis</p>
      {PAGES.map(([href, label]) => {
        const current = href === "/" ? path === "/" || path.startsWith("/scripts") : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={current ? "page" : undefined}
            className={`rounded-md px-2 py-2 md:px-3 ${current ? "bg-white font-semibold text-lapis-700" : "hover:bg-lapis-900"}`}>{label}</Link>
        );
      })}
    </nav>
  );
}
