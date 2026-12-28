"use client";

import Link from "next/link";
import { formatShortDate, reversalLabel } from "@/src/ui/format";
import { CalendarIcon, ChatIcon, PhoneIcon, PinIcon } from "@/src/ui/icons";
import { CardMenu, type CardActions } from "@/src/ui/pipeline/CardMenu";
import type { Outputs } from "@/src/ui/trpc";

export type Card =
  Outputs["pipeline"]["list"]["pages"][number]["cards"][number];

export function summaryOf(card: Card): string {
  const category =
    card.category.charAt(0).toUpperCase() + card.category.slice(1);
  const detail =
    card.firstFinding ?? (card.offer === "LANDING" ? "No website" : null);
  return [`${category} · ${card.zone}`, detail].filter(Boolean).join(". ");
}

export function BusinessCard({
  card,
  closed,
  actions,
}: {
  card: Card;
  closed?: boolean;
  actions: CardActions;
}) {
  return (
    <article
      className="business-card grid gap-3 rounded-xl border p-4"
      data-closed={closed || undefined}
      data-handoff={card.handoff || undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[15px] leading-6 font-medium">
          <Link href={`/businesses/${card.id}`}>{card.name}</Link>
        </h3>
        <CardMenu business={card} actions={actions} />
      </div>
      <p className="line-clamp-2 text-xs leading-5 text-(--card-soft)">
        {summaryOf(card)}
      </p>
      {card.reversal && (
        <p className="justify-self-start rounded-md border border-current px-2 py-0.5 text-xs font-medium">
          {reversalLabel(card.reversal)}
        </p>
      )}

      <ul className="card-extra gap-1.5 text-xs">
        {card.address && (
          <li className="flex items-center gap-2">
            <PinIcon className="size-3.5 shrink-0" />
            {card.address}
          </li>
        )}
        {card.phone && (
          <li className="flex items-center gap-2">
            <PhoneIcon className="size-3.5 shrink-0" />
            {card.phone}
          </li>
        )}
        {card.handoff && <li className="font-medium">Waiting for you</li>}
      </ul>

      <div className="mt-1 flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1.5 rounded-md border border-(--card-soft)/30 px-2 py-1">
          <CalendarIcon className="size-3" />
          {card.contactedAt
            ? formatShortDate(card.contactedAt)
            : "Not contacted"}
        </span>
        <span className="flex items-center gap-1">
          <ChatIcon className="size-3.5" />
          {card.messageCount}
          <span className="sr-only">messages</span>
        </span>
      </div>
    </article>
  );
}
