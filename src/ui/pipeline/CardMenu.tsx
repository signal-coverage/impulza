"use client";

import { Dropdown } from "@heroui/react";
import { useRouter } from "next/navigation";
import { canTransition } from "@/src/domain/state";
import type { BusinessState } from "@/src/domain/types";
import { KebabIcon } from "@/src/ui/icons";
import { PendingButton } from "@/src/ui/loading/PendingButton";

export interface CardActions {
  takeOver: (id: string, handoff: boolean) => void;
  markLost: (id: string) => void;
  /** The business whose action is on its way. */
  actingOn?: string | null;
}

export function CardMenu({
  business,
  actions,
}: {
  business: {
    id: string;
    name: string;
    state: BusinessState;
    handoff: boolean;
  };
  actions: CardActions;
}) {
  const router = useRouter();
  const { id, name, state, handoff } = business;

  return (
    <Dropdown>
      <PendingButton
        isIconOnly
        size="sm"
        variant="ghost"
        aria-label={`Actions for ${name}`}
        className="-mt-1 -mr-2 text-inherit"
        pending={actions.actingOn === id}
        icon={<KebabIcon />}
      />
      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu
          aria-label={`Actions for ${name}`}
          disabledKeys={canTransition(state, "LOST") ? [] : ["lost"]}
        >
          <Dropdown.Item
            id="open"
            textValue="Open"
            onAction={() => router.push(`/businesses/${id}`)}
          >
            Open
          </Dropdown.Item>
          <Dropdown.Item
            id="handoff"
            textValue={handoff ? "Release chat" : "Take over"}
            onAction={() => actions.takeOver(id, !handoff)}
          >
            {handoff ? "Release chat" : "Take over"}
          </Dropdown.Item>
          <Dropdown.Item
            id="lost"
            textValue="Mark lost"
            onAction={() => actions.markLost(id)}
          >
            Mark lost
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
