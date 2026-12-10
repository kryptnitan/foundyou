import { getTranslations } from "next-intl/server";

export async function DemoBanner() {
  const t = await getTranslations("common");
  return (
    <div className="bg-sunshine px-4 py-1.5 text-center text-xs font-semibold text-espresso">
      {t("demoBanner")}
    </div>
  );
}
