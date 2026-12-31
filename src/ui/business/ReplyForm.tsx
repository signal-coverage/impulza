"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { MissingKeys } from "@/src/ui/MissingKeys";
import { Notices } from "@/src/ui/Notices";
import { useTRPC } from "@/src/ui/trpc";
import { useMissing } from "@/src/ui/useMissing";

export function ReplyForm({ id }: { id: string }) {
  const trpc = useTRPC();
  const [body, setBody] = useState("");
  const reply = useMutation(
    trpc.business.reply.mutationOptions({ onSuccess: () => setBody("") }),
  );

  const send = useMissing()("send");
  const off = send.length > 0;

  return (
    <form
      className="grid gap-2 border-t border-line pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        reply.mutate({ id, body });
      }}
    >
      <label className="grid gap-1 text-xs text-soft">
        Reply as yourself (takes over the chat)
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={3}
          maxLength={4096}
          required
          disabled={off}
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink disabled:bg-paper"
        />
      </label>
      <PendingButton
        type="submit"
        variant="primary"
        className="justify-self-end rounded-lg"
        pending={reply.isPending}
        isDisabled={off || (!reply.isPending && !body.trim())}
      >
        Send
      </PendingButton>
      <MissingKeys capability="send" names={send} />
      <Notices error={reply.error?.message} />
    </form>
  );
}
