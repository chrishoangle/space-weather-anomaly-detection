"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Orbit } from "lucide-react";
import { cn } from "@/lib/utils";
import { REPO } from "@/lib/site";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/about", label: "About" },
];

export function SiteHeader() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-semibold whitespace-nowrap">
          <Orbit className="size-5 text-primary" aria-hidden />
          <span>
            Space Weather<span className="hidden sm:inline"> Anomaly Detection</span>
          </span>
        </Link>
        <nav aria-label="Main" className="flex items-center text-sm">
          {NAV.map((item) => {
            const active = path.startsWith(item.href) || (item.href === "/dashboard" && path.startsWith("/anomaly"));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center px-2 text-muted-foreground sm:px-3 transition-colors hover:text-foreground",
                  active && "font-medium text-primary",
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <a
            href={REPO}
            className="flex min-h-11 items-center px-2 text-muted-foreground sm:px-3 transition-colors hover:text-foreground"
          >
            GitHub
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t">
      <div className="mx-auto max-w-6xl space-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <p>
          Built by Christopher Le. Data from{" "}
          <a className="text-foreground underline underline-offset-4" href="https://omniweb.gsfc.nasa.gov/">NASA OMNIWeb</a> and{" "}
          <a className="text-foreground underline underline-offset-4" href="https://www.swpc.noaa.gov/">NOAA SWPC</a>.
        </p>
        <p>Not a space weather forecast. For real alerts, use NOAA SWPC.</p>
      </div>
    </footer>
  );
}
