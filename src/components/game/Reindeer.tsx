"use client";

import { motion } from "motion/react";

/**
 * Олень Буран, ИИ-помощник с идеями подарков. Рисунок свой, SVG.
 * В покое изредка наклоняет голову; пока думает, покачивает рогами и мигает носом.
 * При «уменьшить движение» MotionRoot (reducedMotion="user") гасит трансформации, остаётся статичный рисунок.
 */
export function Reindeer({ thinking = false, className }: { thinking?: boolean; className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 64 64"
      aria-hidden
      className={className}
      animate={thinking ? { rotate: [0, -4, 4, 0] } : { rotate: [0, 0, -6, 0, 0] }}
      transition={thinking ? { duration: 1.1, repeat: Infinity, ease: "easeInOut" } : { duration: 4, repeat: Infinity, ease: "easeInOut", times: [0, 0.7, 0.8, 0.9, 1] }}
      style={{ originX: 0.5, originY: 0.9 }}
    >
      {/* Рога */}
      <motion.g
        stroke="#d9a066"
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
        animate={thinking ? { rotate: [0, 6, -6, 0] } : { rotate: 0 }}
        transition={thinking ? { duration: 0.8, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 }}
        style={{ originX: 0.5, originY: 0.45 }}
      >
        <path d="M22 22 C18 14 14 10 10 8" />
        <path d="M16 13 L10 15" />
        <path d="M19 17 L14 21" />
        <path d="M42 22 C46 14 50 10 54 8" />
        <path d="M48 13 L54 15" />
        <path d="M45 17 L50 21" />
      </motion.g>
      {/* Уши */}
      <ellipse cx="17" cy="29" rx="6" ry="3.2" fill="#8a5a3b" transform="rotate(-25 17 29)" />
      <ellipse cx="47" cy="29" rx="6" ry="3.2" fill="#8a5a3b" transform="rotate(25 47 29)" />
      <ellipse cx="17.5" cy="29" rx="3.5" ry="1.6" fill="#e8b98f" transform="rotate(-25 17.5 29)" />
      <ellipse cx="46.5" cy="29" rx="3.5" ry="1.6" fill="#e8b98f" transform="rotate(25 46.5 29)" />
      {/* Голова и морда */}
      <path d="M20 30 C20 22 44 22 44 30 L42 46 C40 54 24 54 22 46 Z" fill="#a46b45" />
      <ellipse cx="32" cy="47" rx="9" ry="7" fill="#e8c39e" />
      {/* Глаза */}
      <circle cx="26" cy="35" r="2.6" fill="#1b130d" />
      <circle cx="38" cy="35" r="2.6" fill="#1b130d" />
      <circle cx="26.9" cy="34.1" r="0.9" fill="#fff" />
      <circle cx="38.9" cy="34.1" r="0.9" fill="#fff" />
      {/* Румянец */}
      <ellipse cx="23" cy="41" rx="2.4" ry="1.4" fill="#ff7a6b" opacity="0.35" />
      <ellipse cx="41" cy="41" rx="2.4" ry="1.4" fill="#ff7a6b" opacity="0.35" />
      {/* Светящийся нос */}
      <motion.circle
        cx="32"
        cy="44"
        r="8"
        fill="#ff5a4f"
        initial={{ opacity: 0.25 }}
        animate={thinking ? { opacity: [0.15, 0.55, 0.15] } : { opacity: 0.25 }}
        transition={thinking ? { duration: 0.9, repeat: Infinity } : { duration: 0.3 }}
        style={{ filter: "blur(3px)" }}
      />
      <circle cx="32" cy="44" r="4.2" fill="#ff4d43" />
      <circle cx="30.6" cy="42.7" r="1.2" fill="#ffc2bd" />
      {/* Улыбка */}
      <path d="M28.5 50 Q32 52.5 35.5 50" stroke="#6b4329" strokeWidth={1.4} strokeLinecap="round" fill="none" />
    </motion.svg>
  );
}
