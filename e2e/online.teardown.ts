// Teardown hook for online Playwright tests, clearing local D1 and Durable Object state.
import { rmSync } from "node:fs";
import { persist } from "./config/playwright.online.config.ts";

/** Throws away the run's local D1 and Durable Object state. */
export default function teardown(): void {
  rmSync(persist, { recursive: true, force: true });
}
