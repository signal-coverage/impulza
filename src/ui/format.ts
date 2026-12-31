import { TIME_ZONE } from "@/src/domain/schedule";
import type { ReversalKind } from "@/src/domain/types";

const amount = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export function formatArs(value: number): string {
  return `$ ${amount.format(value)}`;
}

const dayMonth = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "short",
});

/** "18 Apr", in Argentina time. */
export function formatShortDate(iso: string): string {
  const parts = dayMonth.formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("day")} ${part("month")}`;
}

const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

const weekday = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
});

/** Weekday of a YYYY-MM-DD key. */
export function weekdayLabel(dateKey: string): string {
  return weekday.format(new Date(`${dateKey}T12:00:00Z`));
}

/** Top of the chart's y axis: an even number at or above the largest bar. */
export function axisMax(value: number): number {
  const step = [2, 4, 10, 20].find((candidate) => value <= candidate);
  return step ?? Math.ceil(value / 10) * 10;
}

const REVERSALS: Record<ReversalKind, string> = {
  PARTIAL_REFUND: "Partly refunded",
  REFUNDED: "Refunded",
  CHARGED_BACK: "Charged back",
};

export function reversalLabel(kind: ReversalKind): string {
  return REVERSALS[kind];
}

/** "PREVIEW_SENT" -> "Preview sent". */
export function stateLabel(state: string): string {
  const words = state.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const RUN_REASONS = {
  PAUSED: "Outreach is paused.",
  CAP_REACHED: "The daily cap is reached.",
  QUEUE_EXHAUSTED: "No more candidates in the active targets.",
  SEND_FAILED: "WhatsApp kept refusing messages.",
  NOT_CONFIGURED: "Sending messages is not set up in this deployment.",
} as const;

export function describeRun(run: {
  contacted: number;
  unreachable: number;
  followedUp?: number;
  followUpsFailed?: boolean;
  reason?: keyof typeof RUN_REASONS;
}): string {
  return [
    `Contacted ${run.contacted}, unreachable ${run.unreachable}.`,
    run.followedUp && `Followed up ${run.followedUp}.`,
    run.followUpsFailed && "WhatsApp kept refusing the follow-up.",
    run.reason && RUN_REASONS[run.reason],
  ]
    .filter(Boolean)
    .join(" ");
}
