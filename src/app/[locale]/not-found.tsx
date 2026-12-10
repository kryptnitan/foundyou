import { Link } from "@/i18n/navigation";
import { LogoMark } from "@/components/Logo";
import { btn } from "@/components/ui/styles";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 text-center">
      <LogoMark className="h-24 w-24 animate-bounce-soft" />
      <h1 className="mt-4 font-display text-5xl font-black">404</h1>
      <Link href="/" className={`${btn.primary} mt-6`}>FoundYou</Link>
    </main>
  );
}
