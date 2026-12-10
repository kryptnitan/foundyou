export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="animate-pop-in rounded-2xl border-2 border-brick/30 bg-brick/10 px-4 py-3 text-sm font-semibold text-brick-ink">
      {message}
    </p>
  );
}
