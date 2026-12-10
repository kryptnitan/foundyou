import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export async function LegalLinks({ className }: { className?: string }) {
  const t = await getTranslations("common");
  const linkTo = (href: string) => {
    const LegalLink = (chunks: React.ReactNode) => (
      <Link href={href} className="font-semibold underline underline-offset-2">{chunks}</Link>
    );
    return LegalLink;
  };
  return (
    <p className={className ?? "text-center text-xs text-cocoa"}>
      {t.rich("legalNote", {
        terms: linkTo("/legal/terms"),
        privacy: linkTo("/legal/privacy"),
        guidelines: linkTo("/legal/guidelines"),
      })}
    </p>
  );
}
