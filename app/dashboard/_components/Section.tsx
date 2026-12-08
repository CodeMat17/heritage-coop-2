"use client";

import { motion } from "framer-motion";

// Fade-in card used by every dashboard section.
export default function Section({
  delay = 0,
  id,
  className = "rounded-2xl bg-card border border-border p-6 shadow-sm",
  children,
}: {
  delay?: number;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div id={id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className={className}>
      {children}
    </motion.div>
  );
}
