/** Who is asking for the panel. Only the owner may see it. */
export type Access =
  | { state: "unconfigured" }
  | { state: "signed-out" }
  | { state: "forbidden"; userId: string }
  | { state: "owner"; userId: string };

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
