import React from "react";

export interface PromoBannerProps {
  title: string;
  description: string;
  ctaLabel: string;
  variant?: "brand" | "muted";
  disabled?: boolean;
  onAction?: () => void;
}

/**
 * Sample parameterized React/TS component for testing Tier 2 (`creak fuzz`) and Tier 3 (`creak lint`).
 * Deliberately includes a tight fixed-height banner (causes text-collision under longer copy),
 * a silent mid-glyph clip box, and a Tailwind hover-contrast trap!
 */
export function PromoBanner({
  title,
  description,
  ctaLabel,
  variant = "brand",
  disabled = false,
  onAction,
}: PromoBannerProps) {
  return (
    <section
      style={{
        position: "relative",
        height: 92,
        padding: 14,
        borderRadius: 12,
        background: variant === "brand" ? "#18181b" : "#f4f4f5",
        color: variant === "brand" ? "#ffffff" : "#18181b",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
      }}
    >
      <div>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{title}</h3>
        <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: "18px" }}>{description}</p>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onAction}
        className="bg-zinc-900 text-white hover:bg-zinc-100 outline-none transition-all"
        style={{
          alignSelf: "flex-start",
          padding: "6px 12px",
          borderRadius: 8,
          border: "none",
          background: "#ffffff",
          color: "#18181b",
          fontSize: 13,
          fontWeight: 600,
        }}
      >
        {ctaLabel}
      </button>
    </section>
  );
}

export interface ClippedBadgeProps {
  label: string;
}

export function ClippedBadge({ label }: ClippedBadgeProps) {
  return (
    <div
      style={{
        width: 110,
        height: 24,
        overflow: "hidden",
        whiteSpace: "nowrap",
        background: "#18181b",
        color: "#ffffff",
        padding: "2px 8px",
        borderRadius: 6,
        fontSize: 13,
      }}
    >
      {label}
    </div>
  );
}
