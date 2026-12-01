"use client";

import Link from "next/link";
import { motion } from "framer-motion";

import type { Locale } from "@/lib/lang";
import type { ArtifactSummary } from "@/contexts/artifact";
import { CATEGORY_ID, getCategory } from "@/lib/consts/categories";
import { getSourceImgUrl } from "@/lib/imgProcessor";
import SkeletonImage from "@/components/SkeletonImage";

const BADGE_IDS = [
  CATEGORY_ID.bvqg,
  CATEGORY_ID.dtqg,
  CATEGORY_ID.dtqgdb,
  CATEGORY_ID.dstg,
];

const MotionLink = motion.create(Link);

export default function ArtifactCard({
  item,
  locale,
}: {
  item: ArtifactSummary;
  locale: string;
}) {
  const badges = (item.categories || [])
    .filter((id) => BADGE_IDS.includes(id))
    .map((id) => {
      const found = getCategory(id);
      if (!found) return null;
      return {
        id,
        code: found.code,
        name: found.name[locale as Locale] || found.name.en || found.name.vi,
      };
    })
    .filter(Boolean)
    .sort();

  return (
    <MotionLink
      href={`/${locale}/artifact/${item.id}`}
      whileHover={{ y: -5, scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 350, damping: 25 }}
      className="group bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm hover:shadow-xl hover:border-viet-red/40 dark:hover:border-viet-red/40 transition-shadow duration-300 overflow-hidden flex flex-col h-full rounded-xs"
    >
      <div className="overflow-hidden relative flex items-center justify-center aspect-square">
        <SkeletonImage
          // No /api/img proxy: googleusercontent is resized by Google (=w500), other
          // hosts are loaded as-is from the source
          src={getSourceImgUrl(item.main_image, 500)}
          alt={`${item.name}${item.artifact_date ? ` (${item.artifact_date})` : ""} - Hiện vật Hàm Anh Các`}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 ease-out"
        />
        {badges.length > 0 && (
          <div className="absolute top-2 left-2 flex flex-col gap-1 z-10 pointer-events-none">
            {badges.map((badge) => (
              <span
                key={badge?.id}
                className={`text-[8px] font-bold tracking-tighter px-1.5 py-0.5 rounded-xs shadow-sm backdrop-blur-md text-white ${badge?.code === "bvqg" ? "bg-amber-500/60" : badge?.code === "dstg" ? "bg-sky-400/60" : "bg-lime-400/60"}`}
              >
                {badge?.name}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="p-3 flex-1 border-t border-stone-100 dark:border-stone-800 flex flex-col">
        <h4
          title={item.name}
          className="font-semibold group-hover:text-viet-red dark:text-stone-100 dark:group-hover:text-viet-red transition-colors mb-1 leading-tight line-clamp-2"
        >
          {item.name}
        </h4>
        <p
          title={item.short_description || ""}
          className="text-stone-500 dark:text-stone-400 text-[9px] leading-relaxed italic opacity-80 font-medium mt-auto line-clamp-2"
        >
          {item.short_description}
        </p>
      </div>
    </MotionLink>
  );
}
