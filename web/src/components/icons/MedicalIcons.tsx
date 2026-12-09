import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function MednexusMark({ className = "w-7 h-7", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="1" y="1" width="30" height="30" rx="7" fill="#174E49" />
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="6.5"
        stroke="#83C5AC"
        strokeOpacity="0.4"
      />
      <path
        d="M16 7.5V24.5M7.5 16H24.5"
        stroke="#C6E5D6"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.48"
      />
      <path
        d="M16 7.5L24.5 16L16 24.5L7.5 16L16 7.5Z"
        stroke="#FFFFFF"
        strokeWidth="1.4"
        strokeLinejoin="round"
        opacity="0.85"
      />
      <rect x="13" y="13" width="6" height="6" rx="1.5" fill="#FFFFFF" />
      <circle cx="16" cy="7.5" r="2.1" fill="#C6E5D6" />
      <circle cx="24.5" cy="16" r="1.9" fill="#FFFFFF" />
      <circle cx="7.5" cy="16" r="1.9" fill="#FFFFFF" />
      <circle cx="16" cy="24.5" r="2.1" fill="#C6E5D6" />
    </svg>
  );
}

export function HospitalBuildingIcon({
  className = "w-4 h-4",
  ...props
}: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4 17V4.5A1.5 1.5 0 015.5 3h9A1.5 1.5 0 0116 4.5V17" />
      <path d="M2.5 17h15" strokeLinecap="round" />
      <path d="M10 6.2v3.6M8.2 8h3.6" strokeLinecap="round" />
      <path d="M8.5 17v-3.5h3V17" strokeLinejoin="round" />
    </svg>
  );
}

export function ChevronRightSmallIcon({
  className = "w-3.5 h-3.5",
  ...props
}: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M6 3.5L10.5 8 6 12.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PassportIdentitySeal({
  className = "w-14 h-14",
  ...props
}: IconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle
        cx="32"
        cy="32"
        r="29"
        stroke="var(--mnx-accent)"
        strokeWidth="1.25"
        strokeDasharray="3 3"
        opacity="0.45"
      />
      <circle
        cx="32"
        cy="32"
        r="23"
        fill="var(--mnx-surface)"
        stroke="var(--mnx-primary-border)"
        strokeWidth="1.5"
      />
      <path
        d="M24 22h16v22a2 2 0 01-2 2H26a2 2 0 01-2-2V22z"
        stroke="var(--mnx-accent)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M27 18h10v4H27v-4z"
        fill="var(--mnx-primary-soft)"
        stroke="var(--mnx-accent)"
        strokeWidth="1.5"
      />
      <path
        d="M32 29.5v7M28.5 33h7"
        stroke="var(--mnx-accent)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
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
