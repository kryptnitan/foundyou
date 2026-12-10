import { getTranslations, setRequestLocale } from "next-intl/server";
import { Wordmark } from "@/components/Logo";
import { ModePicker } from "@/components/ModePicker";
import { getViewer } from "@/server/backend";

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("match") };
}

export default async function MatchPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const { profile } = await getViewer();
  const t = await getTranslations("match");
  return (
    <main>
      <header className="flex justify-center py-5">
        <Wordmark />
      </header>
      <h1 className="mb-4 text-center font-display text-2xl font-black">{t("title")}</h1>
      <ModePicker initial={profile!.last_mode} />
    </main>
  );
}
