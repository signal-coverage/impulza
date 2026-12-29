"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { Field } from "@/src/ui/settings/Field";
import { useTRPC } from "@/src/ui/trpc";

/** Stays mounted while hidden, so what is typed or being added is not lost. */
export function AddTargetForm({ id, hidden }: { id: string; hidden: boolean }) {
  const trpc = useTRPC();
  const add = useMutation(trpc.targets.add.mutationOptions());
  const [category, setCategory] = useState("");
  const [zone, setZone] = useState("");

  return (
    <form
      id={id}
      hidden={hidden}
      aria-label="Add a search target"
      className="panel-in grid gap-2 rounded-lg bg-paper p-3 sm:grid-cols-[repeat(2,minmax(0,14rem))_auto] sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        add.mutate(
          { category, zone },
          {
            onSuccess: () => {
              setCategory("");
              setZone("");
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
      <Field
        label="Zone"
        value={zone}
        onChange={setZone}
        placeholder="Palermo"
        required
      />
      <PendingButton
        type="submit"
        variant="primary"
        className="rounded-lg sm:justify-self-start"
        pending={add.isPending}
      >
        Add target
      </PendingButton>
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
