import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import BusinessPage from "@/app/(panel)/businesses/[id]/page";
import SignInPage from "@/app/(auth)/sign-in/[[...sign-in]]/page";
import SignUpPage from "@/app/(auth)/sign-up/[[...sign-up]]/page";
import type { AppRouter } from "@/src/server/trpc/router";
import { SignOutPrompt } from "@/src/ui/auth/SignOutNow";
import { BusinessDetail } from "@/src/ui/business/BusinessDetail";
import { DemoTools } from "@/src/ui/business/DemoTools";
import { ReplyForm } from "@/src/ui/business/ReplyForm";
import { ResumeChat } from "@/src/ui/business/ResumeChat";
import { SiteDesign } from "@/src/ui/business/SiteDesign";
import { NO_FILTERS } from "@/src/domain/pipeline";
import { BusinessToolbar } from "@/src/ui/pipeline/BusinessToolbar";
import { OutreachSection } from "@/src/ui/settings/OutreachSection";
import { RunNow } from "@/src/ui/settings/RunNow";
import { TRPCProvider, type Outputs } from "@/src/ui/trpc";

// Every mutation is in flight while `flight.on`, with these variables.
const flight = vi.hoisted(() => ({
  on: false,
  variables: undefined as unknown,
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...real,
    useMutation: (...args: Parameters<typeof real.useMutation>) => {
      const mutation = real.useMutation(...args);
      return flight.on
        ? { ...mutation, isPending: true, variables: flight.variables }
        : mutation;
    },
  };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {} }),
}));
vi.mock("@clerk/nextjs", () => ({
  SignIn: ({ fallback }: { fallback?: ReactNode }) => fallback ?? null,
  SignUp: ({ fallback }: { fallback?: ReactNode }) => fallback ?? null,
  useClerk: () => ({ signOut: async () => {} }),
}));

afterEach(() => {
  flight.on = false;
  flight.variables = undefined;
});

const client = createTRPCClient<AppRouter>({
  links: [httpBatchLink({ url: "http://unused" })],
});

function render(
  node: ReactNode,
  seed?: (
    queryClient: QueryClient,
    trpc: ReturnType<typeof createTRPCOptionsProxy<AppRouter>>,
  ) => void,
): string {
  const queryClient = new QueryClient();
  seed?.(
    queryClient,
    createTRPCOptionsProxy<AppRouter>({ client, queryClient }),
  );
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        {node}
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

/** The opening tag and content of the button with this text. */
const button = (html: string, text: string) =>
  html
    .match(/<button[\s\S]*?<\/button>/g)
    ?.find((found) => found.includes(text)) ?? "";

const expectPending = (html: string, text: string) => {
  expect(button(html, text)).toContain('data-pending="true"');
  expect(button(html, text)).toContain('data-slot="spinner"');
};

const expectIdle = (html: string, text: string) => {
  expect(button(html, text)).not.toBe("");
  expect(button(html, text)).not.toContain('data-pending="true"');
};

const targets = [
  {
    id: "t1",
    category: "panadería",
    zone: "Palermo",
    active: true,
    lastRunAt: null,
  },
];

const toolbar = (
  <BusinessToolbar
    options={{ categories: [], zones: [] }}
    loading={false}
    filters={NO_FILTERS}
    onFilters={() => {}}
  />
);

const seeded = () =>
  render(toolbar, (queryClient, trpc) => {
    queryClient.setQueryData(trpc.targets.list.queryKey(), targets);
  });

const settings: Outputs["settings"]["get"]["settings"] = {
  paused: false,
  followUpEnabled: false,
  dailyCap: 10,
  testRecipient: null,
  priceLandingArs: null,
  priceRedesignArs: null,
} as Outputs["settings"]["get"]["settings"];

describe("search queue", () => {
  it("draws rows while the targets are on the way", () => {
    const html = render(toolbar);
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("No targets yet.");
  });

  it("shows each change to the queue while it is being saved", () => {
    expectIdle(seeded(), "Add target");
    flight.on = true;
    flight.variables = { id: "t1", active: false };
    const html = seeded();
    expectPending(html, "Add target");
    expectPending(html, "Remove");
    expect(html).toContain("Saving panadería in Palermo");
  });
});

describe("outreach", () => {
  const outreach = () => render(<OutreachSection settings={settings} />);

  it("shows a switch being saved, leaving Save alone", () => {
    flight.on = true;
    flight.variables = { paused: true };
    const html = outreach();
    expect(html).toContain("Saving sending state");
    expectIdle(html, "Save");
  });

  it("shows the form being saved", () => {
    flight.on = true;
    flight.variables = { dailyCap: 10 };
    const html = outreach();
    expectPending(html, "Save");
    expect(html).not.toContain("Saving sending state");
  });

  it("shows the daily messages being sent", () => {
    flight.on = true;
    expectPending(render(<RunNow paused={false} />), "Sending...");
  });
});

const detail = {
  name: "Panadería Sol",
  business: {
    id: "b1",
    state: "REPLIED",
    offer: "LANDING",
    category: "panadería",
    zone: "Palermo",
    handoff: false,
    phone: null,
    payerEmail: null,
    contactedAt: null,
  },
  address: null,
  website: null,
  order: { status: "PENDING", amountArs: 1000, reversal: null },
  audit: null,
  messages: [],
  resume: "READY",
  design: { chosen: null, automatic: "calido", sent: null },
  links: { preview: null, delivery: null, payment: null },
  canSimulateReply: true,
  canSimulatePayment: true,
} as unknown as Outputs["business"]["get"];

describe("business page", () => {
  it("draws the page while the business is on the way", () => {
    const html = render(<BusinessDetail id="b1" />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading the business");
    expect(html).not.toContain("Loading...");
  });

  it("shows a spinner before the address is known", () => {
    const html = renderToStaticMarkup(
      <>{BusinessPage({ params: new Promise(() => {}) } as never)}</>,
    );
    expect(html).toContain('data-slot="spinner"');
    expect(html).not.toContain("Loading...");
  });

  it("shows the state changes while they are being saved", () => {
    flight.on = true;
    const html = render(<BusinessDetail id="b1" />, (queryClient, trpc) => {
      queryClient.setQueryData(
        trpc.business.get.queryKey({ id: "b1" }),
        detail,
      );
    });
    expectPending(html, "Take over");
    expectPending(html, "Mark lost");
  });

  it("shows a reply and a resume while they are being sent", () => {
    flight.on = true;
    expectPending(render(<ReplyForm id="b1" />), "Send");
    expectPending(
      render(<ResumeChat id="b1" state="READY" handoff={false} />),
      "Resume chat",
    );
  });

  it("shows the demo actions while they run", () => {
    flight.on = true;
    const html = render(<DemoTools detail={detail} />);
    expectPending(html, "Simulate client reply");
    expectPending(html, "Simulate payment");
  });

  it("shows the design being saved", () => {
    const design = (saving: boolean) =>
      renderToStaticMarkup(
        <SiteDesign
          design={detail.design}
          saving={saving}
          onChoose={() => {}}
        />,
      );
    expect(design(true)).toContain('data-slot="spinner"');
    expect(design(true)).toContain("disabled");
    expect(design(false)).not.toContain('data-slot="spinner"');
  });
});

describe("sign-in pages", () => {
  it("show a spinner while the form mounts", () => {
    for (const Page of [SignInPage, SignUpPage]) {
      expect(renderToStaticMarkup(<Page />)).toContain('data-slot="spinner"');
    }
  });

  it("shows that signing out is under way, or that it failed", () => {
    const prompt = (state: "idle" | "leaving" | "failed") =>
      renderToStaticMarkup(<SignOutPrompt state={state} onPress={() => {}} />);
    expectIdle(prompt("idle"), "Sign out");
    expectPending(prompt("leaving"), "Sign out");
    expect(prompt("failed")).toContain("Could not sign out");
  });
});
