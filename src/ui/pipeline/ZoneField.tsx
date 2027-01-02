"use client";

import {
  ComboBox,
  Description,
  Input,
  Label,
  ListBox,
  Spinner,
} from "@heroui/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ZONE_QUERY_MIN } from "@/src/domain/targets";
import { FIELD_INPUT, FIELD_LABEL } from "@/src/ui/settings/Field";
import { useTRPC, type Outputs } from "@/src/ui/trpc";
import { useDebounced } from "@/src/ui/useDebounced";

export type Suggestion = Outputs["targets"]["suggestZones"][number];

/** What the field shows once a suggestion is picked. */
export const shownZone = ({ name, detail }: Suggestion) =>
  [name, detail].filter(Boolean).join(", ");

/**
 * A zone, as free text or picked from Google's suggestions, which ties the
 * search to that place. Editing the text afterwards unties it.
 */
export function ZoneField({
  text,
  picked,
  sessionToken,
  onText,
  onPick,
}: {
  text: string;
  picked: Suggestion | null;
  sessionToken: string;
  onText: (text: string) => void;
  onPick: (suggestion: Suggestion) => void;
}) {
  const trpc = useTRPC();
  // Each ask is billed: wait for a pause, and for enough letters.
  const typed = useDebounced(text.trim());
  const asks = !picked && typed.length >= ZONE_QUERY_MIN;
  const suggestions = useQuery(
    trpc.targets.suggestZones.queryOptions(
      { input: typed, sessionToken },
      {
        enabled: asks,
        retry: false,
        staleTime: Infinity,
        placeholderData: keepPreviousData,
      },
    ),
  );
  const tooShort = text.trim().length < ZONE_QUERY_MIN;
  const items = picked ? [picked] : tooShort ? [] : (suggestions.data ?? []);

  const nothing = tooShort
    ? `Type ${ZONE_QUERY_MIN} letters or more to see places.`
    : suggestions.error
      ? "Suggestions are unavailable. The zone is searched as text."
      : suggestions.isFetching || typed !== text.trim()
        ? "Searching places..."
        : "No places found. The zone is searched as text.";

  return (
    <ComboBox
      fullWidth
      isRequired
      allowsCustomValue
      allowsEmptyCollection
      menuTrigger="input"
      className="gap-1"
      // Google already chose what matches, accents and all.
      defaultFilter={() => true}
      inputValue={text}
      onInputChange={onText}
      value={picked?.placeId ?? null}
      onChange={(id) => {
        const found = items.find((item) => item.placeId === id);
        if (found) onPick(found);
      }}
    >
      <Label className={FIELD_LABEL}>Zone</Label>
      <ComboBox.InputGroup>
        <Input placeholder="Palermo" className={`w-full ${FIELD_INPUT}`} />
      </ComboBox.InputGroup>
      <Description className="text-xs text-soft">
        Pick a suggestion to search only there.
      </Description>
      <ComboBox.Popover>
        <ListBox
          aria-label="Places"
          renderEmptyState={() => (
            <p className="flex items-center gap-2 px-3 py-2 text-xs text-soft">
              {suggestions.isFetching && <Spinner size="sm" color="current" />}
              {nothing}
            </p>
          )}
        >
          {items.map((item) => (
            <ListBox.Item
              key={item.placeId}
              id={item.placeId}
              textValue={shownZone(item)}
            >
              <span className="min-w-0">
                <span className="block text-sm">{item.name}</span>
                <span className="block text-xs text-soft">{item.detail}</span>
              </span>
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
        {items.length > 0 && (
          <p className="px-3 pb-2 text-right text-xs text-soft">Google Maps</p>
        )}
      </ComboBox.Popover>
    </ComboBox>
  );
}
