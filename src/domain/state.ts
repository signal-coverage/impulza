import type { BusinessState } from "@/src/domain/types";

const TRANSITIONS: Record<BusinessState, readonly BusinessState[]> = {
  NEW: ["CONTACTED", "UNREACHABLE", "REPLIED", "LOST", "OPTED_OUT"],
  CONTACTED: ["REPLIED", "UNREACHABLE", "LOST", "OPTED_OUT"],
  REPLIED: ["PREVIEW_SENT", "LOST", "OPTED_OUT"],
  PREVIEW_SENT: ["PAID", "LOST", "OPTED_OUT"],
  PAID: ["DELIVERED"],
  LOST: ["REPLIED", "OPTED_OUT"],
  UNREACHABLE: [],
  OPTED_OUT: [],
  DELIVERED: [],
};

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: BusinessState,
    readonly to: BusinessState,
  ) {
    super(`A business cannot go from ${from} to ${to}`);
    this.name = "InvalidTransitionError";
  }
}

export function canTransition(from: BusinessState, to: BusinessState): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: BusinessState, to: BusinessState): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}
