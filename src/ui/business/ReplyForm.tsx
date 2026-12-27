"use client";

import { Button } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Notices } from "@/src/ui/Notices";
import { useTRPC } from "@/src/ui/trpc";

export function ReplyForm({ id }: { id: string }) {
  const trpc = useTRPC();
  const [body, setBody] = useState("");
  const reply = useMutation(
    trpc.business.reply.mutationOptions({ onSuccess: () => setBody("") }),
  );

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
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
        />
      </label>
      <Button
        type="submit"
        variant="primary"
        className="justify-self-end rounded-lg"
        isDisabled={reply.isPending || !body.trim()}
      >
        Send
      </Button>
      <Notices error={reply.error?.message} />
    </form>
  );
}
