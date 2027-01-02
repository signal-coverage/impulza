/** The panel's sections and the pages under each one. */
import { PANEL_HOME } from "@/src/server/access";
import { HomeIcon, SettingsIcon, StoreIcon } from "@/src/ui/icons";

export const BOARD_PATH = "/dashboard/board";

export const SECTIONS = [
  {
    href: PANEL_HOME,
    label: "Dashboard",
    Icon: HomeIcon,
    pages: [
      { href: PANEL_HOME, label: "Overview" },
      { href: BOARD_PATH, label: "Board" },
    ],
  },
  { href: "/businesses", label: "Businesses", Icon: StoreIcon, pages: null },
  {
    href: "/settings",
    label: "Settings",
    Icon: SettingsIcon,
    pages: [
      { href: "/settings", label: "Outreach & prices" },
      { href: "/settings/templates", label: "Templates" },
      { href: "/settings/zoe", label: "Zoe" },
      { href: "/settings/services", label: "Services" },
    ],
  },
] as const;
