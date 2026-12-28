/** Who is asking for the panel. Only the owner may see it. */
export type Access =
  | { state: "unconfigured" }
  | { state: "signed-out" }
  | { state: "forbidden"; userId: string }
  | { state: "owner"; userId: string };

/** Where the owner lands. "/" is the public landing page, not the panel. */
export const PANEL_HOME = "/dashboard";

const ELSEWHERE = {
  unconfigured: "/setup",
  "signed-out": "/sign-in",
  forbidden: "/not-authorized",
  owner: null,
} as const;

/** Where a visit to the panel goes instead, or null to let it in. */
export function gate(access: Access) {
  return ELSEWHERE[access.state];
}
