import React from "react";

export interface UsageCardProps {
  title: string;
  value: string;
  delta?: string;
  status: "healthy" | "warning" | "critical";
  compact?: boolean;
}

export function UsageCard({
  title,
  value,
  delta,
  status,
  compact = false,
}: UsageCardProps) {
  const badgeColor =
    status === "critical"
      ? { background: "#fee2e2", color: "#991b1b" }
      : status === "warning"
        ? { background: "#fef3c7", color: "#92400e" }
        : { background: "#dcfce7", color: "#166534" };

  return (
    <div
      style={{
        background: "#ffffff",
        border: "1px solid #e4e4e7",
        borderRadius: 8,
        padding: compact ? 10 : 16,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: "#52525b",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            minWidth: 0,
          }}
        >
          {title}
        </span>
        <span
          style={{
            ...badgeColor,
            fontSize: 11,
            fontWeight: 600,
            padding: "2px 8px",
            borderRadius: 999,
            flexShrink: 0,
            whiteSpace: "nowrap",
          }}
        >
          {status}
        </span>
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: "#09090b" }}>
        {value}
      </div>
      {delta && (
        <div style={{ fontSize: 12, color: "#52525b" }}>
          {delta}
        </div>
      )}
    </div>
  );
}
