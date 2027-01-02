"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { RADIUS_OPTIONS } from "@/src/domain/targets";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import {
  shownZone,
  ZoneField,
  type Suggestion,
} from "@/src/ui/pipeline/ZoneField";
import { SelectField } from "@/src/ui/SelectField";
import { Field } from "@/src/ui/settings/Field";
import { useTRPC } from "@/src/ui/trpc";

const WHOLE_ZONE = "zone";
const RADIUS_CHOICES: Array<[string, string]> = [
  [WHOLE_ZONE, "Only inside the zone"],
  ...RADIUS_OPTIONS.map((km): [string, string] => [
    String(km),
    `Within ${km} km`,
  ]),
];

const capitalised = (text: string) =>
  text.charAt(0).toLocaleUpperCase("es-AR") + text.slice(1);

/** Stays mounted while hidden, so what is typed or being added is not lost. */
export function AddTargetForm({ id, hidden }: { id: string; hidden: boolean }) {
  const trpc = useTRPC();
  const add = useMutation(trpc.targets.add.mutationOptions());
  const [category, setCategory] = useState("");
  const [zone, setZone] = useState("");
  const [picked, setPicked] = useState<Suggestion | null>(null);
  /** The owner's words for the picked place: Google's may not be stored. */
  const [name, setName] = useState("");
  const [radius, setRadius] = useState(WHOLE_ZONE);
  const [sessionToken, setSessionToken] = useState(() => crypto.randomUUID());

  const typeZone = (text: string) => {
    // Picking writes the suggestion into the field: that is not typing.
    if (picked && text === shownZone(picked)) return;
    setZone(text);
    setPicked(null);
    setRadius(WHOLE_ZONE);
  };

  return (
    <form
      id={id}
      hidden={hidden}
      aria-label="Add a search target"
      className="panel-in grid gap-2 rounded-lg bg-paper p-3 sm:grid-cols-[repeat(2,minmax(0,16rem))_auto] sm:items-start"
      onSubmit={(event) => {
        event.preventDefault();
        add.mutate(
          {
            category,
            zone: picked ? name : zone,
            ...(picked && {
              zonePlaceId: picked.placeId,
              radiusKm: RADIUS_OPTIONS.find((km) => String(km) === radius),
              sessionToken,
            }),
          },
          {
            onSuccess: () => {
              setCategory("");
              setZone("");
              setPicked(null);
              setRadius(WHOLE_ZONE);
              setSessionToken(crypto.randomUUID());
            },
          },
        );
      }}
    >
      <Field
        label="Category"
        value={category}
        onChange={setCategory}
        placeholder="panadería"
        required
      />
      <ZoneField
        text={picked ? shownZone(picked) : zone}
        picked={picked}
        sessionToken={sessionToken}
        onText={typeZone}
        onPick={(suggestion) => {
          setPicked(suggestion);
          setName(capitalised(zone.trim()));
        }}
      />
      <PendingButton
        type="submit"
        variant="primary"
        // Level with the fields, under their labels.
        className="rounded-lg sm:mt-5 sm:justify-self-start"
        pending={add.isPending}
      >
        Add target
      </PendingButton>
      {picked && (
        <>
          <Field
            label="Zone name"
            value={name}
            onChange={setName}
            hint="Saved with the target, in your words."
            required
          />
          <SelectField
            label="Search radius"
            value={radius}
            options={RADIUS_CHOICES}
            onChange={setRadius}
          />
        </>
      )}
      <p className="text-xs text-soft sm:col-span-full">
        Write categories in Spanish. Each run takes the active target searched
        longest ago.
      </p>
      {add.error && (
        <div className="sm:col-span-full">
          <Notices error={add.error.message} />
        </div>
      )}
    </form>
  );
}
