"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Locale } from "@/lib/lang";

export default function RandomArtifactButton({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [isPicking, setIsPicking] = useState(false);
  // Stays true until the artifact page has actually rendered
  const [isNavigating, startTransition] = useTransition();
  const busy = isPicking || isNavigating;

  // The server picks the id, so the browser never needs the artifact list
  const pickRandom = async () => {
    if (busy) return;
    setIsPicking(true);
    try {
      const res = await fetch("/api/random", { cache: "no-store" });
      if (!res.ok) return;
      const { id } = (await res.json()) as { id?: string };
      if (id) {
        startTransition(() => {
          router.push(`/${locale}/artifact/${id}`);
        });
      }
    } catch (err) {
      console.error("Random artifact failed", err);
    } finally {
      setIsPicking(false);
    }
  };

  return (
    <>
      {busy && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30 backdrop-blur-sm cursor-wait"
        >
          <motion.span
            animate={{ rotate: 360 }}
            transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-viet-red text-white shadow-lg"
          >
            <span className="sr-only">Đang chọn ngẫu nhiên...</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="12" height="12" x="2" y="10" rx="2" ry="2" />
              <path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6" />
              <path d="M6 18h.01" />
              <path d="M10 14h.01" />
              <path d="M15 6h.01" />
              <path d="M18 9h.01" />
            </svg>
          </motion.span>
        </motion.div>
      )}

      <motion.div
        className="fixed bottom-6 right-6 z-[60] flex items-center justify-end"
        initial={{ scale: 0, rotate: -90, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 20, delay: 0.5 }}
      >
        {/* Subtle pulse ring behind button */}
        <span className="absolute inline-flex h-full w-full rounded-full bg-viet-red opacity-30 animate-ping pointer-events-none"></span>

        <motion.button
          onClick={pickRandom}
          disabled={busy}
          aria-busy={busy}
          whileHover={{
            scale: 1.1,
            rotate: 15,
            boxShadow: "0 10px 25px -5px rgba(185, 28, 28, 0.5)",
          }}
          whileTap={{ scale: 0.92, rotate: -15 }}
          className="relative btn bg-viet-red text-white p-3.5 rounded-full shadow-lg transition-colors duration-200 flex items-center justify-center cursor-pointer"
          title="Khám phá ngẫu nhiên (I feel lucky)"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="lucide lucide-dices"
          >
            <rect width="12" height="12" x="2" y="10" rx="2" ry="2" />
            <path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6" />
            <path d="M6 18h.01" />
            <path d="M10 14h.01" />
            <path d="M15 6h.01" />
            <path d="M18 9h.01" />
          </svg>
        </motion.button>
      </motion.div>
    </>
  );
}
