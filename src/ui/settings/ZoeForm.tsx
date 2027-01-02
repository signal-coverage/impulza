"use client";

import { Button, Description, Label, TextArea, TextField } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import {
  REPLY_STYLES,
  replyStyleOf,
  type ReplyStyle,
} from "@/src/domain/replyStyle";
import { MAX_QUOTE_MESSAGE } from "@/src/domain/services";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { SelectField } from "@/src/ui/SelectField";
import { useTRPC, type Outputs } from "@/src/ui/trpc";

const STYLE_LABELS: Record<ReplyStyle, string> = {
  direct: "Direct",
  balanced: "Balanced",
  chatty: "Chatty",
};

const box =
  "rounded-lg border border-line bg-white text-sm text-ink shadow-none";

export function ZoeForm({ values }: { values: Outputs["zoe"]["get"] }) {
  const trpc = useTRPC();
  const update = useMutation(trpc.zoe.update.mutationOptions());
  const [message, setMessage] = useState(values.quoteMessage);
  const [style, setStyle] = useState(values.replyStyle);
  const { editable, defaultMessage } = values;

  return (
    <Panel
      title="Replies"
      description="What Zoe writes to clients. Prices and rules do not change with the style."
    >
      {!editable && (
        <p className="text-sm text-soft">
          Only the owner can change these: Zoe answers on the shared WhatsApp
          number.
        </p>
      )}
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          update.mutate({ quoteMessage: message, replyStyle: style });
        }}
      >
        <TextField
          fullWidth
          className="min-w-0 gap-1"
          value={message}
          onChange={setMessage}
          maxLength={MAX_QUOTE_MESSAGE}
          isReadOnly={!editable}
        >
          <Label className="text-xs font-normal text-soft">
            Message for additional services
          </Label>
          <TextArea rows={5} lang="es" className={box} />
          <Description className="text-xs text-soft">
            Sent as written when a client asks for a service that is quoted
            separately. The chat is then yours.
          </Description>
        </TextField>
        <SelectField
          label="Reply style"
          value={style}
          options={REPLY_STYLES.map((id) => [id, STYLE_LABELS[id]])}
          isDisabled={!editable}
          onChange={(next) => setStyle(replyStyleOf(next))}
        />
        {editable && (
          <div className="flex flex-wrap gap-3">
            <PendingButton
              type="submit"
              variant="primary"
              className="rounded-lg"
              pending={update.isPending}
              isDisabled={!message.trim()}
            >
              Save
            </PendingButton>
            <Button
              variant="tertiary"
              className="rounded-lg"
              isDisabled={update.isPending || message === defaultMessage}
              onPress={() => {
                setMessage(defaultMessage);
                update.mutate({ quoteMessage: null });
              }}
            >
              Restore default
            </Button>
          </div>
        )}
      </form>
      <Notices
        error={update.error?.message}
        notice={update.isSuccess ? "Saved." : null}
      />
    </Panel>
  );
}
