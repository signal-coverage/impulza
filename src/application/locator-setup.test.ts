import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocatorSetup } from "./locator-setup";

const { setupLocatorUI } = vi.hoisted(() => ({ setupLocatorUI: vi.fn() }));

vi.mock("@locator/runtime", () => ({ default: setupLocatorUI }));
vi.mock("react", () => ({ useEffect: vi.fn() }));

// There is no DOM here, so the component is called directly and its effect
// is run by hand.
const mount = async () => {
  const output = LocatorSetup();
  const [effect, deps] = vi.mocked(useEffect).mock.calls[0];
  effect();
  await vi.dynamicImportSettled();
  return { output, deps };
};

describe("LocatorSetup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("renders nothing", async () => {
    const { output } = await mount();

    expect(output).toBeNull();
  });

  it("starts the locator in development", async () => {
    vi.stubEnv("NODE_ENV", "development");

    await mount();

    expect(setupLocatorUI).toHaveBeenCalledOnce();
  });

  it.each(["production", "test"])(
    "does not start the locator in %s",
    async (env) => {
      vi.stubEnv("NODE_ENV", env);

      await mount();

      expect(setupLocatorUI).not.toHaveBeenCalled();
    },
  );

  it("does not start the locator before the effect runs", async () => {
    vi.stubEnv("NODE_ENV", "development");

    LocatorSetup();
    await vi.dynamicImportSettled();

    expect(setupLocatorUI).not.toHaveBeenCalled();
  });

  it("runs the effect only on mount", async () => {
    const { deps } = await mount();

    expect(deps).toEqual([]);
  });
});
