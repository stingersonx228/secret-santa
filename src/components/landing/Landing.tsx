"use client";

import { MotionConfig } from "motion/react";
import { HeroBulb, type HeroCopy } from "./HeroBulb";
import { Features, type FeaturesCopy } from "./Features";
import { Highlights, type HighlightsCopy } from "./Highlights";
import { Faq, FallingToys, FinalCta, type Qa } from "./Sections";
import { Steps, type StepsCopy } from "./Steps";

export type LandingCopy = {
  hero: HeroCopy;
  highlights: HighlightsCopy;
  features: FeaturesCopy;
  toysTitle: string;
  toysText: string;
  steps: StepsCopy;
  faqTitle: string;
  faq: Qa[];
  finalTitle: string;
  finalText: string;
  footer: string;
};

/** Линейный лендинг: прокрутка идёт вниз, и каждое движение на странице привязано к ней. */
export function Landing({ copy }: { copy: LandingCopy }) {
  return (
    <MotionConfig reducedMotion="user">
      <main className="relative bg-[#070c17] text-snow">
        <HeroBulb copy={copy.hero} />
        <Highlights copy={copy.highlights} />
        <Features copy={copy.features} />
        <FallingToys title={copy.toysTitle} text={copy.toysText} />
        <Steps copy={copy.steps} />
        <Faq title={copy.faqTitle} items={copy.faq} />
        <FinalCta title={copy.finalTitle} text={copy.finalText} play={copy.hero.play} gather={copy.hero.gather} />
      </main>
      <footer className="border-t border-wire-strong/50 bg-[#070c17] px-5 py-10 text-center text-sm text-ink-dim">{copy.footer}</footer>
    </MotionConfig>
  );
}
