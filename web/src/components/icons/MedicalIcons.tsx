import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function MednexusMark({ className = "w-7 h-7", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="6"
        fill="var(--mnx-primary)"
      />
      <path
        d="M14 6.5V21.5M6.5 14H21.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.9"
      />
      <circle cx="14" cy="14" r="3" fill="#FFFFFF" />
      <circle cx="14" cy="6.5" r="1.75" fill="#ABEFC6" />
      <circle cx="21.5" cy="14" r="1.75" fill="#FFFFFF" />
    </svg>
  );
}

export function SearchIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="M13 13l4 4" strokeLinecap="round" />
    </svg>
  );
}

export function BellIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M15 8a5 5 0 10-10 0c0 4.5-2 6-2 6h14s-2-1.5-2-6z"
        strokeLinejoin="round"
      />
      <path d="M8.5 16.5a1.5 1.5 0 003 0" strokeLinecap="round" />
    </svg>
  );
}

export function WarningIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M10 2.75L18 16.5H2L10 2.75z" strokeLinejoin="round" />
      <path d="M10 8v4" strokeLinecap="round" />
      <circle cx="10" cy="14.25" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ShieldCheckIcon({
  className = "w-4 h-4",
  ...props
}: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M10 2.25l6 2.5v4.5c0 4.1-2.55 7.45-6 8.5-3.45-1.05-6-4.4-6-8.5v-4.5l6-2.5z"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 10l1.75 1.75L12.75 8.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ClockIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="10" cy="10" r="7.25" />
      <path
        d="M10 6v4.25l2.75 1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CloseIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
    </svg>
  );
}

export function ChevronIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M7.5 5l5 5-5 5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MenuIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" strokeLinecap="round" />
    </svg>
  );
}

export function UserIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="10" cy="6.75" r="3" />
      <path
        d="M4.25 16.5c.65-2.75 3-4.25 5.75-4.25s5.1 1.5 5.75 4.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PhoneIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M5.5 3.5h2.75l1.25 3.25-1.75 1.25a9.5 9.5 0 004.25 4.25l1.25-1.75 3.25 1.25v2.75a1.5 1.5 0 01-1.6 1.5C8.55 15.65 4.35 11.45 4 5.1A1.5 1.5 0 015.5 3.5z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RefreshIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M15.75 7.5A6.25 6.25 0 004.5 6.5M4.25 12.5a6.25 6.25 0 0011.25 1"
        strokeLinecap="round"
      />
      <path
        d="M16 4v3.5h-3.5M4 16v-3.5h3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function NavModuleIcon({
  module,
  className = "w-[18px] h-[18px]",
}: {
  module: string;
  className?: string;
}) {
  switch (module) {
    case "overview":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <rect x="3" y="3.5" width="6" height="6" rx="1.25" />
          <rect x="11" y="3.5" width="6" height="4" rx="1.25" />
          <rect x="11" y="9.5" width="6" height="7" rx="1.25" />
          <rect x="3" y="11.5" width="6" height="5" rx="1.25" />
        </svg>
      );
    case "hospital-network":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <rect x="3" y="4" width="5" height="5" rx="1" />
          <rect x="12" y="4" width="5" height="5" rx="1" />
          <rect x="7.5" y="12" width="5" height="5" rx="1" />
          <path d="M8 6.5h4M6 9l3 3M14 9l-3 3" />
        </svg>
      );
    case "medicine-inventory":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <rect x="3" y="4" width="14" height="12" rx="1.5" />
          <path d="M3 8.5h14M10 11v3M8.5 12.5h3" strokeLinecap="round" />
        </svg>
      );
    case "predictive-intelligence":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <path d="M3 14.5l4.25-4.25 3 2.5L17 6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13.5 6H17v3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "procurement":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <path d="M4 4h12v12H4z" strokeLinejoin="round" />
          <path d="M7 8h6M7 11.5h4" strokeLinecap="round" />
        </svg>
      );
    case "risk-calendar":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <rect x="3" y="4.5" width="14" height="12.5" rx="1.5" />
          <path d="M3 8.5h14M6.5 2.75v3M13.5 2.75v3" strokeLinecap="round" />
        </svg>
      );
    case "transfers":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <path d="M4 7h11.5M12.5 4L16 7l-3.5 3M16 13H4.5M7.5 10L4 13l3.5 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "emergency-centre":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <circle cx="10" cy="10" r="7.25" />
          <path d="M10 6.5v4.25M10 13.5v.25" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" className={className}>
          <circle cx="10" cy="10" r="6" />
        </svg>
      );
  }
}
