"use client";

import { MotionConfig, motion } from "motion/react";
import { NumberTicker } from "@/components/ui/number-ticker";

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Slides a section into place once. It never hides content, so nothing depends on it running. */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ y: 16 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.45, ease: "easeOut", delay }}
    >
      {children}
    </motion.div>
  );
}

/** The ticker counts up from zero, so the real value is what screen readers get. */
export function Ticker({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const text = value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="motion-reduce:hidden">
        <NumberTicker
          value={value}
          decimalPlaces={decimals}
          className="tracking-normal text-inherit dark:text-inherit"
        />
      </span>
      <span aria-hidden className="hidden motion-reduce:inline">{text}</span>
    </>
  );
}
