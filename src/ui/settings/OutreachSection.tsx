"use client";

import { Spinner, Switch } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import {
  FOLLOW_UP_AFTER_DAYS,
  FOLLOW_UP_UNTIL_DAYS,
} from "@/src/domain/recontact";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { MissingKeys } from "@/src/ui/MissingKeys";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { Field } from "@/src/ui/settings/Field";
import { RunNow } from "@/src/ui/settings/RunNow";
import { useTRPC, type Outputs } from "@/src/ui/trpc";
import { useMissing } from "@/src/ui/useMissing";

type Settings = Outputs["settings"]["get"]["settings"];

const numberOrNull = (value: string) =>
  value.trim() === "" ? null : Number(value);

function Saving({ label }: { label: string }) {
  return (
    <span role="status" className="flex items-center text-soft">
      <Spinner size="sm" color="current" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function OutreachSection({ settings }: { settings: Settings }) {
  const trpc = useTRPC();
  const update = useMutation(trpc.settings.update.mutationOptions());
  // Which part of the section is being saved, to show it there.
  const saving = update.isPending ? update.variables : undefined;
  const savingForm = saving !== undefined && "dailyCap" in saving;
  const [dailyCap, setDailyCap] = useState(String(settings.dailyCap));
  const [testRecipient, setTestRecipient] = useState(
    settings.testRecipient ?? "",
  );
  const [landing, setLanding] = useState(
    String(settings.priceLandingArs ?? ""),
  );
  const [redesign, setRedesign] = useState(
    String(settings.priceRedesignArs ?? ""),
  );
  const missing = useMissing();
  // Turning outreach on is refused; turning it off never is.
  const sendOff = missing("send").length > 0;

  return (
    <Panel
      title="Sending and prices"
      description="While paused, no message leaves the system."
    >
      {(["send", "reply", "payments", "alerts"] as const).map((capability) => (
        <MissingKeys
          key={capability}
          capability={capability}
          names={missing(capability)}
        />
      ))}

      <Switch
        isSelected={settings.paused}
        isDisabled={update.isPending || (sendOff && settings.paused)}
        onChange={(paused) => update.mutate({ paused })}
      >
        <Switch.Content className="flex items-center gap-3 text-sm font-medium">
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          {settings.paused ? "Paused" : "Sending enabled"}
          {saving && "paused" in saving && (
            <Saving label="Saving sending state" />
          )}
        </Switch.Content>
      </Switch>

      <div className="grid gap-1">
        <Switch
          isSelected={settings.followUpEnabled}
          isDisabled={
            update.isPending || (sendOff && !settings.followUpEnabled)
          }
          onChange={(followUpEnabled) => update.mutate({ followUpEnabled })}
        >
          <Switch.Content className="flex items-center gap-3 text-sm font-medium">
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            Follow up with businesses that never replied
            {saving && "followUpEnabled" in saving && (
              <Saving label="Saving follow-up" />
            )}
          </Switch.Content>
        </Switch>
        <p className="text-xs text-soft">
          The daily run writes to each of them once, {FOLLOW_UP_AFTER_DAYS} to{" "}
          {FOLLOW_UP_UNTIL_DAYS} days after the first message, using at most
          half the daily cap.
        </p>
      </div>

      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          update.mutate({
            dailyCap: Number(dailyCap),
            testRecipient: testRecipient.trim() || null,
            priceLandingArs: numberOrNull(landing),
            priceRedesignArs: numberOrNull(redesign),
          });
        }}
      >
        <Field
          label="Daily cap (templates sent per day)"
          hint="First messages, follow-ups and resumed chats."
          type="number"
          min={1}
          max={50}
          required
          value={dailyCap}
          onChange={setDailyCap}
        />
        <Field
          label="Test recipient"
          type="tel"
          placeholder="11 2345-6789"
          hint="When set, every message goes to this number instead."
          value={testRecipient}
          onChange={setTestRecipient}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Landing page price (ARS)"
            type="number"
            min={1}
            value={landing}
            onChange={setLanding}
          />
          <Field
            label="Redesign price (ARS)"
            type="number"
            min={1}
            value={redesign}
            onChange={setRedesign}
          />
        </div>
        <PendingButton
          type="submit"
          variant="primary"
          className="justify-self-start rounded-lg"
          pending={savingForm}
          isDisabled={update.isPending && !savingForm}
        >
          Save
        </PendingButton>
      </form>
      <Notices
        error={update.error?.message}
        notice={update.isSuccess ? "Saved." : null}
      />
      <RunNow paused={settings.paused} />
    </Panel>
  );
}
