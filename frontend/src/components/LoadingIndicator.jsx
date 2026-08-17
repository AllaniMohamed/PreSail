import React from "react";

/**
 * Simple loading spinner.
 *
 * Props:
 * - label: optional text displayed below the spinner
 * - size: spinner size in pixels
 * - spinnerColor: color of the animated spinning line
 * - backgroundColor: color of the static background circle
 * - labelColor: color of the label
 * - className: optional classes for the wrapper
 */
export default function LoadingIndicator({
  label,
  size = 48,
  spinnerColor = "var(--accent)",
  backgroundColor = "var(--muted-bg)",
  className = "",
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-4 ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className="animate-spin"
        aria-label={label || "Loading"}
        role="status"
      >
        {/* Background ring */}
        <circle
          cx="16"
          cy="16"
          r="14"
          stroke={backgroundColor}
          strokeWidth="4"
        />

        {/* Animated spinning line */}
        <circle
          cx="16"
          cy="16"
          r="14"
          fill="none"
          stroke={spinnerColor}
          strokeWidth="4"
          strokeDasharray="100"
          strokeDashoffset="75"
          strokeLinecap="round"
        />
      </svg>

      {label && (
        <span
          className="text-sm font-medium"
          style={{ fontFamily: "var(--mono)" }}
        >
          {label}
        </span>
      )}
    </div>
  );
}