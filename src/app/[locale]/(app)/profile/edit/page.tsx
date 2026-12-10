import { getTranslations, setRequestLocale } from "next-intl/server";
import { DatingPrefsForm } from "@/components/forms/DatingPrefsForm";
import { ProfileForm } from "@/components/forms/ProfileForm";
import { btn } from "@/components/ui/styles";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { localizedCountries } from "@/lib/flag";
import { usernameChangeAvailableAt } from "@/lib/validation";
import { backend, getViewer } from "@/server/backend";

export default async function EditProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { user, profile } = await getViewer();
  const prefs = await backend().getPrivate(user!.id);
  const t = await getTranslations("profile");
  const tc = await getTranslations("common");
  const availableAt = usernameChangeAvailableAt(profile!.username_changed_at);

  return (
    <main>
      <header className="flex items-center gap-2 py-4">
        <Link href="/profile" className={cn(btn.ghost, "px-3")} aria-label={tc("back")}>
          <span className="inline-block rtl:rotate-180" aria-hidden="true">←</span>
        </Link>
        <h1 className="font-display text-2xl font-black">{t("edit")}</h1>
      </header>
      <ProfileForm profile={profile!} variant="edit" usernameAvailableAt={availableAt?.toISOString() ?? null}
        countries={localizedCountries(locale)}
      />
      {prefs && (
        <div className="mt-8">
          <DatingPrefsForm prefs={prefs} />
        </div>
      )}
    </main>
  );
}
