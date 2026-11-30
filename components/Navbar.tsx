"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import Logo from "@/components/Logo";
import ThemeSwitcher from "@/components/ThemeSwitcher";

import { langLabels } from "@/lib/lang";

function PlayingCardsFan({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className || "lucide lucide-playing-cards-fan"}
    >
      <path d="M12.65 7.65a2 2 0 0 1 2.629-1.046l5.51 2.374a2 2 0 0 1 1.046 2.628l-3.957 9.184a2 2 0 0 1-2.628 1.046l-5.51-2.374a2 2 0 0 1-1.046-2.628z" />
      <path d="M18 7.777V4a2 2 0 0 0-2-2h-6a2 2 0 0 0-2 2v10a2 2 0 0 0 1.137 1.805" />
      <path d="m8 4.389-4.364.809a2 2 0 0 0-1.602 2.33l1.822 9.833a2 2 0 0 0 2.331 1.602l2.542-.47" />
    </svg>
  );
}

const links = [
  { url: "map", labelId: "nav_map" },
  { url: "timeline", labelId: "nav_timeline" },
  { url: "references", labelId: "nav_references" },
  { url: "download", labelId: "nav_download" },
  { url: "badge", labelId: "nav_badge" },
];

export default function Navbar({
  locale,
  dict,
}: {
  locale: string;
  dict: any;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isLinkOpen, setIsLinkOpen] = useState(false);

  const langDropdownRef = useRef<HTMLDivElement>(null);
  const linkDropdownRef = useRef<HTMLDivElement>(null);

  const currentLang =
    langLabels.find((l) => l.code === locale) || langLabels[0];

  /* Close dropdown when click outside */
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        langDropdownRef.current &&
        !langDropdownRef.current.contains(event.target as Node)
      ) {
        setIsLangOpen(false);
      }

      if (
        linkDropdownRef.current &&
        !linkDropdownRef.current.contains(event.target as Node)
      ) {
        setIsLinkOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Locale switcher
  function switchLocale(newLocale: string) {
    const segments = pathname.split("/");
    segments[1] = newLocale;
    router.push(segments.join("/"));
  }

  return (
    <nav className="bg-stone-100 dark:bg-stone-900 border-b-2 border-viet-red sticky top-0 z-50 shadow-sm transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        {/* Logo */}
        <Link
          href={`/${locale}`}
          title="Home"
          className="flex items-center space-x-3 group shrink-0"
        >
          <Logo className="size-10 text-viet-red" />
          <div className="hidden sm:flex flex-col">
            <span className="text-lg font-extrabold leading-none text-viet-red dark:text-stone-100 group-hover:text-viet-red transition-colors uppercase tracking-tight">
              {dict.museum_name}
            </span>
            <span className="text-[9px] text-stone-500 dark:text-stone-400 font-extralight tracking-widest uppercase mt-0.5">
              {dict.museum_sub}
            </span>
          </div>
        </Link>

        {/* Actions */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Search */}
          <Link
            href={`/${locale}/search`}
            hrefLang={locale}
            title={dict.nav_search}
            className={`btn flex items-center justify-center p-2.5 md:px-3 md:py-2 md:space-x-1 rounded-full md:rounded-sm transition-all ${pathname.includes("search") ? "text-viet-red bg-red-50 md:bg-transparent dark:bg-red-900/10 md:dark:bg-transparent" : "text-stone-500 hover:text-viet-red hover:bg-stone-200 md:hover:bg-transparent dark:hover:bg-stone-800 md:dark:hover:bg-transparent"}`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill={pathname.includes("search") ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="lucide lucide-search-icon lucide-search"
            >
              <path d="m21 21-4.34-4.34" />
              <circle cx="11" cy="11" r="8" />
            </svg>
            <span className="hidden md:inline text-[10px] font-extrabold uppercase tracking-wider">
              {dict.nav_search}
            </span>
          </Link>

          {/* Collection */}
          <Link
            href={`/${locale}/collection`}
            hrefLang={locale}
            title={dict.nav_collection || "Bộ sưu tập"}
            className={`btn flex items-center justify-center p-2.5 md:px-3 md:py-2 md:space-x-1 rounded-full md:rounded-sm transition-all ${pathname.includes("collection") ? "text-viet-red bg-red-50 md:bg-transparent dark:bg-red-900/10 md:dark:bg-transparent" : "text-stone-500 hover:text-viet-red hover:bg-stone-200 md:hover:bg-transparent dark:hover:bg-stone-800 md:dark:hover:bg-transparent"}`}
          >
            <PlayingCardsFan className="size-[21px]" />
            <span className="hidden md:inline text-[10px] font-extrabold uppercase tracking-wider">
              {dict.nav_collection || "Bộ sưu tập"}
            </span>
          </Link>

          {/* Map */}
          <Link
            href={`/${locale}/map`}
            hrefLang={locale}
            title={dict.nav_map}
            className={`btn hidden sm:flex items-center justify-center p-2.5 md:px-3 md:py-2 md:space-x-1 rounded-full md:rounded-sm transition-all ${pathname.includes("map") ? "text-viet-red bg-red-50 md:bg-transparent dark:bg-red-900/10 md:dark:bg-transparent" : "text-stone-500 hover:text-viet-red hover:bg-stone-200 md:hover:bg-transparent dark:hover:bg-stone-800 md:dark:hover:bg-transparent"}`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="lucide lucide-map"
            >
              <path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z" />
              <path d="M15 5.764v15" />
              <path d="M9 3.236v15" />
            </svg>
            <span className="hidden md:inline text-[10px] font-extrabold uppercase tracking-wider">
              {dict.nav_map}
            </span>
          </Link>

          {/* Contribute */}
          <Link
            href={`/${locale}/supporting`}
            hrefLang={locale}
            title={dict.nav_contribute}
            className={`btn hidden sm:flex items-center justify-center p-2.5 md:px-3 md:py-2 md:space-x-1 rounded-full md:rounded-sm hover:text-viet-red hover:bg-stone-200 md:hover:bg-transparent dark:hover:bg-stone-800 md:dark:hover:bg-transparent transition-all ${pathname.includes("/supporting") ? "text-viet-red" : "text-stone-500"}`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="lucide lucide-arrow-up-from-line-icon lucide-arrow-up-from-line"
            >
              <path d="m18 9-6-6-6 6" />
              <path d="M12 3v14" />
              <path d="M5 21h14" />
            </svg>
            <span className="hidden md:inline text-[10px] font-extrabold uppercase tracking-wider">
              {dict.nav_contribute}
            </span>
          </Link>

          {/* Saved */}
          <Link
            href={`/${locale}/saved`}
            hrefLang={locale}
            title={dict.nav_saved}
            className={`btn flex items-center justify-center p-2.5 md:px-3 md:py-2 md:space-x-1 rounded-full md:rounded-sm transition-all ${pathname.includes("saved") ? "text-viet-red bg-red-50 md:bg-transparent dark:bg-red-900/10 md:dark:bg-transparent" : "text-stone-500 hover:text-viet-red hover:bg-stone-200 md:hover:bg-transparent dark:hover:bg-stone-800 md:dark:hover:bg-transparent"}`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill={pathname.includes("saved") ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="lucide lucide-bookmark-icon lucide-bookmark"
            >
              <path d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z" />
            </svg>
            <span className="hidden md:inline text-[10px] font-extrabold uppercase tracking-wider">
              {dict.nav_saved}
            </span>
          </Link>

          <ThemeSwitcher />

          {/* Language dropdown */}
          <div className="relative" ref={langDropdownRef}>
            <button
              onClick={() => setIsLangOpen(!isLangOpen)}
              className="btn size-10 rounded-full hover:bg-stone-200/50 flex justify-center items-center text-stone-600 dark:text-stone-300 transition-all hover:text-viet-red!"
              aria-label="Language selector"
            >
              <span className="text-[10px] font-extrabold text-stone-700 dark:text-stone-300 uppercase hover:text-viet-red!">
                {currentLang.label}
              </span>
            </button>

            <AnimatePresence>
              {isLangOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="absolute inline-block min-w-max right-0 mt-2 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-sm shadow-xl py-1 z-50 origin-top-right overflow-hidden"
                >
                  {langLabels.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => switchLocale(lang.code)}
                      className={`w-full cursor-pointer whitespace-nowrap text-left px-4 py-2 text-xs font-medium hover:bg-stone-50 dark:hover:bg-stone-700 hover:text-viet-red transition-colors flex justify-between items-center ${
                        locale === lang.code
                          ? "text-viet-red font-extrabold"
                          : "text-stone-600 dark:text-stone-300"
                      }`}
                    >
                      {lang.fullName}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* More links */}
          <div className="relative" ref={linkDropdownRef}>
            <button
              onClick={() => setIsLinkOpen(!isLinkOpen)}
              className="btn size-10 rounded-full hover:bg-stone-200/50 flex justify-center items-center text-stone-600 dark:text-stone-300 transition-all hover:text-viet-red!"
              aria-label="Webpage selector"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="lucide lucide-ellipsis-vertical-icon lucide-ellipsis-vertical hover:text-viet-red"
              >
                <circle cx="12" cy="12" r="1" />
                <circle cx="12" cy="5" r="1" />
                <circle cx="12" cy="19" r="1" />
              </svg>
            </button>

            <AnimatePresence>
              {isLinkOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="absolute inline-block min-w-max right-0 mt-2 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-sm shadow-xl py-1 z-50 origin-top-right overflow-hidden"
                >
                  {links.map((link) => (
                    <Link
                      key={link.url}
                      href={`/${locale}/${link.url}`}
                      hrefLang={locale}
                      className={`${link.url === "map" ? "sm:hidden " : ""}whitespace-nowrap text-left px-4 py-2 text-xs font-medium hover:bg-stone-50 dark:hover:bg-stone-700 hover:text-viet-red transition-colors flex justify-between items-center ${pathname.includes(link.url) ? "text-viet-red bg-stone-50 dark:bg-stone-700 font-extrabold" : "text-stone-600 dark:text-stone-300"}`}
                    >
                      {dict[link.labelId]}
                    </Link>
                  ))}
                  <Link
                    href={`/${locale}/supporting`}
                    hrefLang={locale}
                    className={`sm:hidden whitespace-nowrap text-left px-4 py-2 text-xs font-medium hover:bg-stone-50 dark:hover:bg-stone-700 hover:text-viet-red transition-colors flex justify-between items-center border-t border-stone-100 dark:border-stone-700 mt-1 pt-2 ${pathname.includes("/supporting") ? "text-viet-red bg-stone-50 dark:bg-stone-700 font-extrabold" : "text-stone-600 dark:text-stone-300"}`}
                  >
                    {dict.nav_contribute}
                  </Link>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </nav>
  );
}
