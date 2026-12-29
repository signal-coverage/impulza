"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { useTRPC, type Outputs } from "@/src/ui/trpc";

type Detail = Outputs["business"]["get"];

/** Development only: the server refuses these calls anywhere else. */
export function DemoTools({ detail }: { detail: Detail }) {
  const trpc = useTRPC();
  const { business, order, canSimulateReply, canSimulatePayment } = detail;
  const [body, setBody] = useState("Hola, me interesa");
  const reply = useMutation(trpc.business.simulateReply.mutationOptions());
  const payment = useMutation(trpc.business.simulatePayment.mutationOptions());
  const payable = canSimulatePayment && order?.status === "PENDING";
  const answerable =
    canSimulateReply &&
    !["NEW", "UNREACHABLE", "OPTED_OUT"].includes(business.state);
  if (!payable && !answerable) return null;

  return (
    <Panel title="Demo tools">
      <p className="text-xs text-soft">
        Development only. Nothing is sent and no money moves.
      </p>
      {answerable && (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            reply.mutate({ id: business.id, body });
          }}
        >
          <label className="grid gap-1 text-xs text-soft">
            Write as the client
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={2}
              maxLength={4096}
              required
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
            />
          </label>
          <p className="text-xs text-soft">
            {business.handoff
              ? "The chat is taken over: release it so the agent answers."
              : "Once the preview is sent, try “Me gusta, quiero pagar”."}
          </p>
          <PendingButton
            type="submit"
            variant="outline"
            className="justify-self-end rounded-lg"
            pending={reply.isPending}
            isDisabled={!reply.isPending && !body.trim()}
          >
            Simulate client reply
          </PendingButton>
        </form>
      )}
      {payable && (
        <PendingButton
          variant="outline"
          className="justify-self-start rounded-lg"
          pending={payment.isPending}
          onPress={() => payment.mutate({ id: business.id })}
        >
          Simulate payment
        </PendingButton>
      )}
      <Notices error={(reply.error ?? payment.error)?.message} />
    </Panel>
  );
}
