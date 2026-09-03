import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" {...props}>
      <path d="M4 12 12 4M6 4h6v6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function ArrowRightIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" {...props}>
      <path d="M3 9h11M10 5l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" {...props}>
      <path d="m3.2 8.3 3 3 6.7-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChevronIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" {...props}>
      <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" {...props}>
      <circle cx="9" cy="9" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M9 5.5V9l2.4 1.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" {...props}>
      <rect x="6" y="6" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M12 4V3.5A1.5 1.5 0 0 0 10.5 2h-7A1.5 1.5 0 0 0 2 3.5v7A1.5 1.5 0 0 0 3.5 12H4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" {...props}>
      <path d="M14.4 7A5.7 5.7 0 1 0 14 11.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M14.5 3.8V7h-3.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GearIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" {...props}>
      <path d="M8.1 2.6h3.8l.5 2a6.5 6.5 0 0 1 1.1.7l2-.6 1.9 3.2-1.5 1.4a6.6 6.6 0 0 1 0 1.4l1.5 1.4-1.9 3.2-2-.6a6.5 6.5 0 0 1-1.1.7l-.5 2H8.1l-.5-2a6.5 6.5 0 0 1-1.1-.7l-2 .6-1.9-3.2 1.5-1.4a6.6 6.6 0 0 1 0-1.4L2.6 7.9l1.9-3.2 2 .6a6.5 6.5 0 0 1 1.1-.7l.5-2Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="10" cy="10" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function EthereumIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
      <circle cx="16" cy="16" r="16" fill="#627eea" />
      <path d="m16.498 4 7.497 12.22-7.497-3.35V4Z" fill="#fff" fillOpacity=".602" />
      <path d="m16.498 4-7.498 12.22 7.498-3.35V4Z" fill="#fff" />
      <path d="M16.498 21.968v6.027L24 17.616l-7.502 4.352Z" fill="#fff" fillOpacity=".602" />
      <path d="M16.498 27.995v-6.028L9 17.616l7.498 10.379Z" fill="#fff" />
      <path d="m16.498 20.573 7.497-4.353-7.497-3.348v7.701Z" fill="#fff" fillOpacity=".2" />
      <path d="m9 16.22 7.498 4.353v-7.701L9 16.22Z" fill="#fff" fillOpacity=".602" />
    </svg>
  );
}

export function MoneroIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
      <circle cx="16" cy="16" r="16" fill="#f60" />
      <path
        d="M15.97 5.235c5.985 0 10.825 4.84 10.825 10.824 0 1.2-.194 2.356-.558 3.432h-3.226v-9.094l-7.04 7.04-7.04-7.04v9.094H5.704a11.07 11.07 0 0 1-.557-3.432c0-5.984 4.84-10.824 10.824-10.824Zm-1.612 13.786L16 20.635l1.613-1.614 3.051-3.08v5.72h4.547a10.806 10.806 0 0 1-9.24 5.192c-3.902 0-7.334-2.082-9.24-5.192h4.546v-5.72l3.08 3.08Z"
        fill="#fff"
      />
    </svg>
  );
}

export function NetworkGraphIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path
        d="M5 7 17 5M17 5l2 11M19 16 9 19M9 19l-5-5M4 14 5 7M5 7l14 9M17 5 9 19"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <circle cx="5" cy="7" r="2" fill="currentColor" />
      <circle cx="17" cy="5" r="2" fill="currentColor" />
      <circle cx="19" cy="16" r="2" fill="currentColor" />
      <circle cx="9" cy="19" r="2" fill="currentColor" />
      <circle cx="4" cy="14" r="2" fill="currentColor" />
    </svg>
  );
}

export function ZeroPercentIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <text
        x="12"
        y="15.3"
        fill="currentColor"
        fontFamily="inherit"
        fontSize="10"
        fontWeight="850"
        textAnchor="middle"
      >
        0%
      </text>
    </svg>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" {...props}>
      <path d="M9 2.2 15 4.5v4.2c0 3.5-2.5 5.8-6 7.1-3.5-1.3-6-3.6-6-7.1V4.5L9 2.2Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="m6.4 8.8 1.7 1.7 3.5-3.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function WalletIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" {...props}>
      <path d="M3 4.5h10.5A1.5 1.5 0 0 1 15 6v7H4.5A1.5 1.5 0 0 1 3 11.5v-7Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M3 5.5V4a1.5 1.5 0 0 1 1.5-1.5H12V5M11.5 8H15v3h-3.5A1.5 1.5 0 0 1 10 9.5 1.5 1.5 0 0 1 11.5 8Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
