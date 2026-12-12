import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { avatarGradient, brand } from "./tokens";

/* ------------------------------------------------------------------ */
/* Logo                                                                */
/* ------------------------------------------------------------------ */

export function Logo({
  size = 28,
  showWordmark = true,
}: {
  size?: number;
  showWordmark?: boolean;
}) {
  return (
    <span className="ts-logo" aria-label={brand.name}>
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#141726" />
        <rect x="5" y="5" width="9.5" height="9.5" rx="3" fill="#6e5bff" />
        <rect x="17.5" y="5" width="9.5" height="9.5" rx="3" fill="#c9f95b" />
        <rect x="5" y="17.5" width="9.5" height="9.5" rx="3" fill="#57c6ff" />
        <rect
          x="17.5"
          y="17.5"
          width="9.5"
          height="9.5"
          rx="3"
          fill="#ff7a5c"
        />
      </svg>
      {showWordmark ? <span className="ts-logo-word">{brand.name}</span> : null}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  block = false,
  loading = false,
  className = "",
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`ts-btn ts-btn--${variant} ts-btn--${size}${block ? " ts-btn--block" : ""} ${className}`.trim()}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : null}
      <span>{children}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: "default" | "raised" | "outline";
  padded?: boolean;
}

export function Card({
  tone = "default",
  padded = true,
  className = "",
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`ts-card ts-card--${tone}${padded ? " ts-card--padded" : ""} ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Badge                                                               */
/* ------------------------------------------------------------------ */

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "primary" | "accent" | "success" | "warning" | "danger";
}) {
  return <span className={`ts-badge ts-badge--${tone}`}>{children}</span>;
}

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

import { useState } from "react";

export function Avatar({
  id,
  name,
  size = 40,
  ring = false,
}: {
  id: string;
  name: string;
  size?: number;
  ring?: boolean;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const [failed, setFailed] = useState(false);
  const src = `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(id)}&size=${size}`;
  return (
    <span
      className={`ts-avatar${ring ? " ts-avatar--ring" : ""}`}
      style={{
        width: size,
        height: size,
        background: failed ? avatarGradient(id) : "#1a1f33",
        fontSize: Math.round(size * 0.4),
        overflow: "hidden",
      }}
      aria-hidden="true"
    >
      {failed ? (
        initial
      ) : (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          onError={() => setFailed(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Spinner                                                             */
/* ------------------------------------------------------------------ */

export function Spinner({ size = 22 }: { size?: number }) {
  return (
    <span
      className="ts-spinner"
      style={{ width: size, height: size }}
      role="status"
      aria-label="Loading"
    />
  );
}

/* ------------------------------------------------------------------ */
/* Field                                                               */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <label className="ts-field" htmlFor={htmlFor}>
      <span className="ts-field-label">{label}</span>
      {children}
      {hint ? <span className="ts-field-hint">{hint}</span> : null}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Empty state                                                         */
/* ------------------------------------------------------------------ */

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="ts-empty">
      {icon ? <div className="ts-empty-icon">{icon}</div> : null}
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Progress                                                            */
/* ------------------------------------------------------------------ */

export function Progress({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div
      className="ts-progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
    >
      <span style={{ width: `${clamped * 100}%` }} />
    </div>
  );
}
