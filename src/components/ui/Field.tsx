import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { hint as hintCls, input, label as labelCls } from "./styles";

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string };

export function Field({ label, hint, error, id, className, ...rest }: Props) {
  const fid = id ?? rest.name;
  return (
    <div className={className}>
      <label htmlFor={fid} className={labelCls}>{label}</label>
      <input
        id={fid}
        aria-invalid={!!error}
        aria-describedby={hint ? `${fid}-hint` : undefined}
        className={cn(input, error && "border-brick")}
        {...rest}
      />
      {hint && <p id={`${fid}-hint`} className={hintCls}>{hint}</p>}
    </div>
  );
}
