import type { Metadata } from "next";
import { getLangDict, locales } from "@/lib/lang";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getLangDict(locale);

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://btvh.vercel.app";
  const languageAlternates: Record<string, string> = {
    "x-default": `${baseUrl}/vi/supporting`,
  };
  locales.forEach((l) => {
    languageAlternates[l] = `${baseUrl}/${l}/supporting`;
  });

  return {
    title: dict.contribute_title,
    description: dict.contribute_meta_desc,
    alternates: {
      canonical: `${baseUrl}/${locale}/supporting`,
      languages: languageAlternates,
    },
    openGraph: {
      title: `${dict.contribute_title} | ${dict.museum_name}`,
      description: dict.contribute_meta_desc,
      url: `${baseUrl}/${locale}/supporting`,
    },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
