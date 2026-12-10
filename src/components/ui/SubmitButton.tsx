"use client";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/cn";
import { btn } from "./styles";

export function SubmitButton({
  children, pendingText, variant = "primary", className, name, value,
}: {
  children: React.ReactNode; pendingText?: string; variant?: keyof typeof btn; className?: string;
  name?: string; value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={cn(btn[variant], "w-full", className)}>
      {pending ? (pendingText ?? children) : children}
    </button>
  );
}
