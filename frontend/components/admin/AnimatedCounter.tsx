"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useSpring, useMotionValue } from "framer-motion";

interface AnimatedCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  className?: string;
}

export default function AnimatedCounter({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  duration = 1.5,
  className,
}: AnimatedCounterProps) {
  const motionValue = useMotionValue(0);
  const springValue = useSpring(motionValue, {
    damping: 30,
    stiffness: 200,
    duration: duration * 1000,
  });

  const prevValueRef = useRef(value);

  useEffect(() => {
    const from = prevValueRef.current;
    prevValueRef.current = value;

    // Jump to old value instantly, then animate to new value
    motionValue.jump(from);
    requestAnimationFrame(() => {
      motionValue.set(value);
    });
  }, [value, motionValue]);

  const [displayValue, setDisplayValue] = useState("0");

  useEffect(() => {
    const unsubscribe = springValue.on("change", (latest) => {
      const formatted = new Intl.NumberFormat("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(latest);
      setDisplayValue(formatted);
    });

    return () => unsubscribe();
  }, [springValue, decimals]);

  return (
    <motion.span
      layout
      className={className}
      transition={{ type: "spring", stiffness: 200, damping: 30 }}
    >
      {prefix}
      {displayValue}
      {suffix}
    </motion.span>
  );
}
