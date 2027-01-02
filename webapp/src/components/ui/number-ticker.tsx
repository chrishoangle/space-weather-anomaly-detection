"use client"

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react"
import { animate, useInView } from "motion/react"

import { cn } from "@/lib/utils"

interface NumberTickerProps extends ComponentPropsWithoutRef<"span"> {
  /** The value to count to. */
  value: number
  /** The value to start counting from. */
  startValue?: number
  /** The direction to count in. */
  direction?: "up" | "down"
  /** The delay before counting. */
  delay?: number
  /** The number of decimal places to show. */
  decimalPlaces?: number
}

function formatNumber(value: number, decimalPlaces: number) {
  return Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(Number(value.toFixed(decimalPlaces)))
}

export function NumberTicker({
  value,
  startValue = 0,
  direction = "up",
  delay = 0,
  className,
  decimalPlaces = 0,
  ...props
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const initialValue = direction === "down" ? value : startValue
  const isInView = useInView(ref, { once: true, margin: "0px" })

  // A fixed-length tween, not the stock spring. The spring creeps toward its
  // target for seconds, and a metric that reads 0.657 on its way to 0.661 is wrong.
  useEffect(() => {
    if (!isInView) return
    const target = direction === "down" ? startValue : value
    const controls = animate(initialValue, target, {
      delay,
      duration: 0.9,
      ease: "easeOut",
      onUpdate: (latest) => {
        if (ref.current) {
          ref.current.textContent = formatNumber(latest, decimalPlaces)
        }
      },
    })
    return () => controls.stop()
  }, [isInView, delay, value, direction, startValue, initialValue, decimalPlaces])

  return (
    <span
      ref={ref}
      className={cn(
        "inline-block tracking-wider text-black tabular-nums dark:text-white",
        className
      )}
      {...props}
    >
      {formatNumber(initialValue, decimalPlaces)}
    </span>
  )
}
