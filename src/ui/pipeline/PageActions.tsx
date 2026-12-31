"use client";

import { useClerk } from "@clerk/nextjs";
import { Dropdown } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PlusIcon, UserIcon } from "@/src/ui/icons";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { MissingKeys } from "@/src/ui/MissingKeys";
import { useMissing } from "@/src/ui/useMissing";

function OwnerDropdown({
  onSignOut,
  leaving = false,
}: {
  onSignOut?: () => void;
  leaving?: boolean;
}) {
  const router = useRouter();
  return (
    <Dropdown>
      <PendingButton
        variant="ghost"
        pending={leaving}
        className="bg-transparent px-3 text-sm font-medium"
        icon={<UserIcon />}
      >
        {leaving ? "Signing out..." : "Me"}
      </PendingButton>
      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu aria-label="Owner">
          <Dropdown.Item
            id="settings"
            textValue="Settings"
            onAction={() => router.push("/settings")}
          >
            Settings
          </Dropdown.Item>
          {onSignOut ? (
            <Dropdown.Item
              id="sign-out"
              textValue="Sign out"
              onAction={onSignOut}
            >
              Sign out
            </Dropdown.Item>
          ) : null}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

function SignedInOwnerMenu() {
  const { signOut } = useClerk();
  const [state, setState] = useState<"idle" | "leaving" | "failed">("idle");
  return (
    <>
      {state === "failed" && (
        <span role="alert" className="text-xs font-medium">
          Could not sign out. Try again.
        </span>
      )}
      <OwnerDropdown
        leaving={state === "leaving"}
        onSignOut={() => {
          setState("leaving");
          signOut({ redirectUrl: "/sign-in" }).catch(() => setState("failed"));
        }}
      />
    </>
  );
}

// Inlined at build time; useClerk only works under ClerkProvider.
export const OwnerMenu = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  ? SignedInOwnerMenu
  : OwnerDropdown;

/** The owner's menu and the search for new businesses. */
export function PageActions({
  onFind,
  finding,
}: {
  onFind: () => void;
  finding: boolean;
}) {
  const search = useMissing()("search");
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <OwnerMenu />
      <PendingButton
        variant="primary"
        className="rounded-lg"
        pending={finding}
        isDisabled={search.length > 0}
        icon={<PlusIcon />}
        onPress={onFind}
      >
        {finding ? "Searching..." : "Find businesses"}
      </PendingButton>
      <MissingKeys capability="search" names={search} />
    </div>
  );
}
