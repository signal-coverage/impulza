"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { canTransition } from "@/src/domain/state";
import { Conversation } from "@/src/ui/business/Conversation";
import { DeleteBusiness } from "@/src/ui/business/DeleteBusiness";
import { DemoTools } from "@/src/ui/business/DemoTools";
import { OrderLinks } from "@/src/ui/business/OrderLinks";
import { ReplyForm } from "@/src/ui/business/ReplyForm";
import { ResumeChat } from "@/src/ui/business/ResumeChat";
import { MissingKeys } from "@/src/ui/MissingKeys";
import { useMissing } from "@/src/ui/useMissing";
import { SiteDesign } from "@/src/ui/business/SiteDesign";
import {
  formatArs,
  formatShortDate,
  reversalLabel,
  stateLabel,
} from "@/src/ui/format";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { DetailSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { useTRPC, type Outputs } from "@/src/ui/trpc";

type Detail = Outputs["business"]["get"];

const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

function Facts({ detail }: { detail: Detail }) {
  const { business, address, website, order } = detail;
  const facts: Array<[string, React.ReactNode]> = [
    ["Offer", business.offer === "LANDING" ? "Landing page" : "Redesign"],
    ["Category", business.category],
    ["Zone", business.zone],
    ["Phone", business.phone ?? "—"],
    ["Payment email", business.payerEmail ?? "—"],
    ["Address", address ?? "—"],
    [
      "Website",
      website && isWebUrl(website) ? (
        <a
          href={website}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all underline"
        >
          {website}
        </a>
      ) : (
        (website ?? "—")
      ),
    ],
    [
      "First contact",
      business.contactedAt ? formatShortDate(business.contactedAt) : "—",
    ],
    [
      "Order",
      order ? `${formatArs(order.amountArs)} · ${stateLabel(order.status)}` : "—",
    ],
  ];
  if (order?.reversal) {
    const { kind, amountArs, at } = order.reversal;
    facts.push([
      reversalLabel(kind),
      [amountArs > 0 && formatArs(amountArs), formatShortDate(at)]
        .filter(Boolean)
        .join(" · "),
    ]);
  }
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {facts.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-soft">{term}</dt>
          <dd className="min-w-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Audit({ audit }: { audit: Detail["audit"] }) {
  if (!audit) return <p className="text-sm text-soft">Not audited.</p>;
  return (
    <div className="grid gap-2 text-sm">
      <p>
        Mobile performance: <strong>{audit.score}</strong> / 100
      </p>
      {audit.findings.length === 0 ? (
        <p className="text-soft">No problems found.</p>
      ) : (
        <ul className="list-disc pl-5" lang="es">
          {audit.findings.map((finding) => (
            <li key={finding}>{finding}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BusinessDetail({ id }: { id: string }) {
  const trpc = useTRPC();
  const query = useQuery(trpc.business.get.queryOptions({ id }));
  const setHandoff = useMutation(trpc.business.setHandoff.mutationOptions());
  const markLost = useMutation(trpc.business.markLost.mutationOptions());
  const setDesign = useMutation(trpc.business.setDesign.mutationOptions());
  const router = useRouter();
  const missing = useMissing();
  // The business is gone by the time the screen refreshes: no error for that.
  const [deleted, setDeleted] = useState(false);
  const error = deleted
    ? undefined
    : (query.error ?? setHandoff.error ?? markLost.error ?? setDesign.error)
        ?.message;
  const detail = query.data;

  return (
    <div className="grid gap-5 px-5 py-6 md:px-8">
      <Link href="/businesses" className="text-sm text-soft hover:underline">
        ← Businesses
      </Link>
      <Notices error={error} />
      {!detail ? (
        !error && <DetailSkeleton label="Loading the business" />
      ) : (
        <>
          <header className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-medium tracking-tight">
              {detail.name}
            </h1>
            <span className="rounded-md border border-line px-2 py-0.5 text-xs">
              {stateLabel(detail.business.state)}
            </span>
            {detail.order?.reversal && (
              <span className="rounded-md border border-ink px-2 py-0.5 text-xs font-medium">
                {reversalLabel(detail.order.reversal.kind)}
              </span>
            )}
            {detail.business.handoff && (
              <span className="rounded-md bg-ink px-2 py-0.5 text-xs text-white">
                Waiting for you
              </span>
            )}
            <div className="ml-auto flex gap-2">
              <PendingButton
                variant="primary"
                className="rounded-lg"
                pending={setHandoff.isPending}
                onPress={() =>
                  setHandoff.mutate({ id, handoff: !detail.business.handoff })
                }
              >
                {detail.business.handoff ? "Release chat" : "Take over"}
              </PendingButton>
              <PendingButton
                variant="outline"
                className="rounded-lg"
                pending={markLost.isPending}
                isDisabled={!canTransition(detail.business.state, "LOST")}
                onPress={() => markLost.mutate({ id })}
              >
                Mark lost
              </PendingButton>
              <DeleteBusiness
                detail={detail}
                onDeleted={() => {
                  setDeleted(true);
                  router.replace("/businesses");
                }}
              />
            </div>
          </header>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="grid content-start gap-5">
              <Panel title="Business">
                <Facts detail={detail} />
                <SiteDesign
                  design={detail.design}
                  saving={setDesign.isPending}
                  onChoose={(design) => setDesign.mutate({ id, design })}
                />
                <OrderLinks detail={detail} />
              </Panel>
              <Panel title="Site audit">
                <Audit audit={detail.audit} />
              </Panel>
              <DemoTools detail={detail} />
            </div>
            <Panel title="Conversation">
              <MissingKeys capability="reply" names={missing("reply")} />
              <MissingKeys capability="payments" names={missing("payments")} />
              <Conversation messages={detail.messages} />
              <ResumeChat
                id={id}
                state={detail.resume}
                handoff={detail.business.handoff}
              />
              <ReplyForm id={id} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
