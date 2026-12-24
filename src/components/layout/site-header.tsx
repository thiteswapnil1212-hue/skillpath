"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SkillPathLogo } from "@/components/layout/skillpath-logo";
import { TextSizeControl } from "@/components/layout/text-size-control";

const links = [
  { href: "/learn", label: "Learning path" },
  { href: "/arena", label: "Coding arena" },
  { href: "/mock-test", label: "Mock test" },
  { href: "/practice", label: "Practice" },
  { href: "/glossary", label: "Glossary" },
  { href: "/bookmarks", label: "Bookmarks" },
  { href: "/parent-report", label: "Parent report" },
  { href: "/assessment", label: "Assessment" },
  { href: "/login/teacher", label: "Teacher login" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (pathname === "/") return null;
  if (pathname.startsWith("/login/")) {
    return (
      <header className="relative z-40 border-b border-white/[.07] bg-canvas/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex shrink-0" aria-label="SkillPath home">
            <SkillPathLogo dark />
          </Link>
          <Link href="/" className="inline-flex items-center gap-2 rounded-full border border-white/[.12] bg-white/[.04] px-4 py-2 text-xs font-semibold text-white/70 transition hover:border-brand/40 hover:bg-brand/[.08] hover:text-brand">
            <ArrowLeft size={14} aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </header>
    );
  }
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex min-h-[72px] max-w-7xl items-center justify-between gap-5 px-5 sm:px-8">
        <Link href="/" className="flex shrink-0" aria-label="SkillPath home" onClick={() => setOpen(false)}><SkillPathLogo dark /></Link>
        <button type="button" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="grid size-10 place-items-center border border-[#303030] text-white lg:hidden">{open ? <X size={18} /> : <Menu size={18} />}</button>
        <nav aria-label="Main navigation" className={`${open ? "absolute left-4 right-4 top-[70px] flex" : "hidden"} flex-col gap-1 border border-[#292929] bg-[#090909] p-3 lg:static lg:flex lg:flex-row lg:items-center lg:border-0 lg:bg-transparent lg:p-0`}>
          {links.map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setOpen(false)} className="whitespace-nowrap px-3 py-2.5 text-[13px] font-semibold text-white/50 transition hover:text-white sm:px-4">
              {link.label}
            </Link>
          ))}
          <span className="px-3 py-2 lg:px-1 lg:py-0"><TextSizeControl /></span>
          <Link href="/student" onClick={() => setOpen(false)} className="ml-1 inline-flex items-center justify-center gap-1 bg-brand px-4 py-2.5 text-[13px] font-bold text-[#171411] transition hover:bg-brand-dark">
            Open workspace <ArrowUpRight size={15} />
          </Link>
        </nav>
      </div>
    </header>
  );
}
