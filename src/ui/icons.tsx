type IconProps = { className?: string };

const icon = (paths: React.ReactNode) =>
  function Icon({ className = "size-4" }: IconProps) {
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        {paths}
      </svg>
    );
  };

export const HomeIcon = icon(
  <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />,
);
export const StoreIcon = icon(
  <>
    <path d="M4 9v12h16V9" />
    <path d="M3 9l2-6h14l2 6zM9 21v-6h6v6" />
  </>,
);
export const SettingsIcon = icon(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" />
  </>,
);
export const SearchIcon = icon(
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </>,
);
export const SortIcon = icon(<path d="M4 7h16M7 12h10M10 17h4" />);
export const FilterIcon = icon(
  <>
    <path d="M3 8h10M19 8h2M3 16h2M11 16h10" />
    <circle cx="16" cy="8" r="2.5" />
    <circle cx="8" cy="16" r="2.5" />
  </>,
);
export const UserIcon = icon(
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1-4 4.5-6 8-6s7 2 8 6" />
  </>,
);
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const CloseIcon = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const ArrowRightIcon = icon(<path d="M4 12h16M14 6l6 6-6 6" />);
export const SwapIcon = icon(
  <path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4" />,
);
export const KebabIcon = icon(
  <path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth={2.8} />,
);
export const CalendarIcon = icon(
  <>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </>,
);
export const ChatIcon = icon(<path d="M4 4h16v13H9l-5 4z" />);
export const PinIcon = icon(
  <>
    <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
    <circle cx="12" cy="10" r="2.5" />
  </>,
);
export const PhoneIcon = icon(
  <path d="M5 3h4l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" />,
);
export const ArrowIcon = icon(<path d="M5 12h14m-6-6 6 6-6 6" />);
export const EyeIcon = icon(
  <>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
  </>,
);
export const EyeOffIcon = icon(
  <>
    <path d="M9.9 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.4 3.3M6.1 6.1C3.4 8 2 12 2 12s3.5 7 10 7a10 10 0 0 0 5.9-1.9" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </>,
);
