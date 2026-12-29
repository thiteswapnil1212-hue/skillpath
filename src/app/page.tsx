import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Circle, Route } from "lucide-react";
import { HeroSculpture } from "@/components/landing/hero-sculpture";
import { HowItWorks, LandingStats, MarqueeStrip, TryDemoButton } from "@/components/landing/landing-sections";
import { SkillPathLogo } from "@/components/layout/skillpath-logo";
import { GradientText, SplitReveal } from "@/components/ui/text-animation";
import { MagneticButton } from "@/components/ui/magnetic-button";
import { Reveal } from "@/components/ui/reveal";
import { FirstVisitOnboarding } from "@/components/onboarding/first-visit";

export const metadata: Metadata = {
  title: { absolute: "SkillPath — Learn with direction." },
  description: "A 12-question check-in finds your weakest concept, then coding missions help you practise it.",
};

function MiniGraph() {
  return <div>
    <div className="relative h-[330px] overflow-hidden rounded-2xl border border-white/10 bg-[#080808] p-5 sm:h-[390px] sm:p-8">
      <div className="absolute inset-0 opacity-25 [background-image:linear-gradient(#fff1_1px,transparent_1px),linear-gradient(90deg,#fff1_1px,transparent_1px)] [background-size:36px_36px]" />
      <svg viewBox="0 0 620 300" className="relative h-full w-full" fill="none" aria-label="Preview of the SkillPath concept graph">
        <path className="graph-flow" d="M82 228c83-15 78-111 175-108 91 2 90 89 185 52 42-16 49-72 92-94" stroke="#e8b96a" strokeOpacity=".45" strokeWidth="1.5" /><path d="M82 228c83-15 78-111 175-108 91 2 90 89 185 52 42-16 49-72 92-94" stroke="#e8b96a" strokeWidth="3" strokeLinecap="round" /><path d="M257 120 222 58M442 172l-12 77M534 78l40 44" stroke="#555" />
        <g fill="#050505" stroke="#fff" strokeWidth="2"><circle cx="82" cy="228" r="15" /><circle cx="257" cy="120" r="20" /><circle cx="442" cy="172" r="18" /><circle cx="534" cy="78" r="23" /></g><g fill="#e8b96a"><circle cx="82" cy="228" r="4" /><circle cx="257" cy="120" r="5" /><circle cx="442" cy="172" r="5" /><circle cx="534" cy="78" r="6" /></g><g fill="#888" fontSize="11" fontFamily="Arial" className="hidden sm:block"><text x="57" y="270">Variables</text><text x="232" y="80">Loops</text><text x="420" y="214">Arrays</text><text x="501" y="45">Mastery</text></g>
      </svg>
      <div className="absolute bottom-5 left-5 flex items-center gap-2 text-[10px] uppercase tracking-[.18em] text-white/40 sm:bottom-8 sm:left-8"><Route size={13} /> Explore the graph <ArrowUpRight size={13} /></div>
    </div>
    <div className="mt-3 flex flex-wrap gap-2 sm:hidden" aria-label="Concept graph legend">{["Variables", "Loops", "Arrays", "Mastery"].map((label) => <span key={label} className="rounded-full border border-white/10 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[.13em] text-white/60">{label}</span>)}</div>
  </div>;
}

export default function HomePage() {
  return <main className="aurora min-h-screen overflow-hidden bg-canvas text-white">
    <FirstVisitOnboarding />
    <header className="relative z-20 mx-auto flex max-w-[1440px] items-center justify-between border-b border-white/10 px-5 py-5 sm:px-8 lg:px-12">
      <Link href="/" aria-label="SkillPath home"><SkillPathLogo dark /></Link>
      <nav className="hidden items-center gap-8 text-[13px] font-medium text-white/55 md:flex"><Link href="#how-it-works" className="transition hover:text-white">How it works</Link><Link href="/login/student" className="transition hover:text-white">Student sign in</Link><Link href="/login/teacher" className="transition hover:text-white">Teacher sign in</Link></nav>
      <span className="flex items-center gap-4 md:hidden"><Link href="/login/teacher" className="text-[12px] font-semibold">Teacher sign in <ArrowUpRight size={14} className="inline" /></Link><Link href="/login/student" className="text-[12px] font-semibold">Student sign in <ArrowUpRight size={14} className="inline" /></Link></span>
    </header>
    <section className="relative isolate mx-auto grid min-h-[calc(100vh-76px)] max-w-[1440px] grid-cols-1 items-center gap-8 overflow-hidden px-5 py-12 sm:px-8 lg:grid-cols-12 lg:gap-0 lg:px-12 lg:py-8">
      <HeroSculpture />
      <div className="relative z-10 lg:col-span-5 lg:pr-6"><p className="hero-copy-enter hero-copy-delay-1 mb-7 text-[11px] uppercase tracking-[.24em] text-brand/75">Personalised coding practice</p><SplitReveal className="hero-copy-enter hero-copy-delay-2 max-w-[590px] text-[52px] font-medium leading-[.98] sm:text-[76px] lg:text-[84px]">Learn with direction.</SplitReveal><p className="hero-copy-enter hero-copy-delay-3 mt-8 max-w-[410px] text-base leading-7 text-white/50 sm:text-lg">Take a 12-question check-in, find your weakest concept, and practise it with coding missions.</p><div className="hero-copy-enter hero-copy-delay-4 mt-9 flex flex-wrap gap-3"><MagneticButton><Link href="/assessment" className="cta-shine inline-flex items-center gap-2 bg-brand px-5 py-3.5 text-sm font-semibold text-ink shadow-[0_14px_40px_rgba(232,185,106,.28)] transition hover:bg-brand-dark">Start the check-in <ArrowUpRight size={16} /></Link></MagneticButton><MagneticButton><TryDemoButton /></MagneticButton></div><div className="hero-copy-enter hero-copy-delay-5 mt-10"><LandingStats /></div></div>
      <a href="#how-it-works" aria-label="Scroll to how it works" className="hero-scroll-cue absolute bottom-5 left-1/2 z-20 grid size-10 -translate-x-1/2 place-items-center rounded-full border border-white/15 bg-black/20 text-white/50 backdrop-blur transition hover:border-brand/50 hover:text-brand"><ChevronDown size={18} aria-hidden="true" /></a>
    </section>
    <section aria-labelledby="start-here-heading" className="mx-auto max-w-[1440px] border-t border-white/10 px-5 py-14 sm:px-8 lg:px-12"><p className="eyebrow text-brand">Start here</p><h2 id="start-here-heading" className="mt-4 text-2xl font-medium leading-tight sm:text-4xl">New to SkillPath? Three steps.</h2><ol className="mt-8 grid gap-4 sm:grid-cols-3">{[["1 · Check-in","Twelve quick questions find your weak concept. No pass or fail — it sets your starting point.","/assessment","Take the check-in"],["2 · Learn","Read the idea behind each concept, see worked examples and common mistakes.","/learn","See the learning path"],["3 · Arena","Code missions with hidden tests, hints, and a short viva.","/arena","Open the arena"]].map(([title,body,href,action]) => <li key={title} className="glass-card rounded-2xl border border-white/10 p-5"><h3 className="text-sm font-bold text-brand">{title}</h3><p className="mt-2 text-sm leading-6 text-white/50">{body}</p><Link href={href} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline decoration-brand/30 underline-offset-8 transition hover:decoration-brand">{action} <ArrowUpRight size={14} /></Link></li>)}</ol></section>
    <MarqueeStrip />
    <section id="how-it-works" className="mx-auto max-w-[1440px] border-t border-white/10 px-5 py-24 sm:px-8 lg:px-12 lg:py-32"><Reveal><div className="mb-12 max-w-xl"><p className="eyebrow text-brand">How it works</p><h2 className="mt-5 text-3xl font-medium leading-tight sm:text-5xl">A clear next step, every time.</h2></div></Reveal><HowItWorks /></section>
    <section className="mx-auto max-w-[1440px] border-t border-white/10 px-5 py-24 sm:px-8 lg:px-12 lg:py-32"><div className="grid gap-10 lg:grid-cols-12 lg:items-end"><Reveal className="lg:col-span-4"><p className="eyebrow text-brand">The learning graph</p><h2 className="mt-5 max-w-[460px] text-3xl font-medium leading-tight sm:text-5xl">See the relationship between{" "}<GradientText>ideas.</GradientText></h2><p className="mt-6 max-w-[390px] text-sm leading-6 text-white/45">Each concept shows what to learn before it, so you always know the next step.</p><Link href="/learn" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-brand underline decoration-brand/30 underline-offset-8 transition hover:decoration-brand">See your concept map <ArrowUpRight size={15} /></Link></Reveal><div className="lg:col-span-7 lg:col-start-6"><MiniGraph /></div></div></section>
    
    <section className="mx-auto max-w-[1440px] border-t border-white/10 px-5 py-24 sm:px-8 lg:px-12 lg:py-32"><div className="glass-card gradient-border aurora relative overflow-hidden rounded-2xl p-7 sm:p-10"><p className="eyebrow text-brand">Start now</p><h2 className="mt-5 max-w-xl text-4xl font-medium sm:text-6xl">Start with your weakest concept.</h2><p className="mt-4 max-w-md text-sm leading-6 text-white/50">See exactly which concept to practise next — and why.</p><MagneticButton className="mt-8"><Link href="/assessment" className="cta-shine inline-flex items-center gap-2 bg-brand px-5 py-3.5 text-sm font-semibold text-[#171411] shadow-[0_14px_40px_rgba(232,185,106,.28)] transition hover:bg-brand-dark">Start the check-in <ArrowUpRight size={16} /></Link></MagneticButton></div></section>
    <footer className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 border-t border-white/10 px-5 py-7 text-[10px] uppercase text-white/60 sm:px-8 lg:px-12"><SkillPathLogo compact dark /><span>SkillPath</span><span className="flex items-center gap-2"><Circle size={7} fill="currentColor" /> Adaptive learning</span></footer>
  </main>;
}
