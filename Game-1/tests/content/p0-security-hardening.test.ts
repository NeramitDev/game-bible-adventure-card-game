import { afterEach, describe, expect, it, vi } from "vitest";
import { assertNoForbiddenVerseKeys } from "@/content/schemas";
import {
  checkScopedRateLimit,
  isIpLocked,
  recordIpFailure,
  recordScopedFailure,
  resetAllIpLockouts,
} from "@/server/auth/pin";
import { RealtimeBroadcaster } from "@/server/realtime/broadcaster";
import { createSseResponse } from "@/server/realtime/sse";

afterEach(() => {
  vi.useRealTimers();
  resetAllIpLockouts();
});

describe("P0 Security Hardening: Schemas, SSE, and Rate Limiting", () => {
  it("rejects snake_case verse keys and nesting depth > 20 in assertNoForbiddenVerseKeys", () => {
    expect(() =>
      assertNoForbiddenVerseKeys({ questions: [{ verse_text: "forbidden" }] }),
    ).toThrow(/Forbidden verse-text field/);

    let deep: Record<string, unknown> = { ok: true };
    for (let i = 0; i < 25; i++) {
      deep = { nested: deep };
    }
    expect(() => assertNoForbiddenVerseKeys(deep)).toThrow(/Maximum nesting depth/);
  });

  it("does not leak keepalive intervals when SSE aborts mid-snapshot and enforces subscriber limits", async () => {
    vi.useFakeTimers();
    const broadcaster = new RealtimeBroadcaster();
    const ac = new AbortController();

    let resolveSnapshot!: (val: unknown) => void;
    const snapshotPromise = new Promise((resolve) => {
      resolveSnapshot = resolve;
    });

    const res = await createSseResponse({
      request: new Request("http://localhost/api/island/events", {
        signal: ac.signal,
      }),
      channel: "island:ch1",
      subscriberKey: "user:u1",
      broadcaster,
      getSnapshot: () => snapshotPromise,
    });
    expect(res.status).toBe(200);

    // Abort before getSnapshot resolves
    ac.abort();
    resolveSnapshot({ ok: true });
    await vi.runOnlyPendingTimersAsync();

    expect(broadcaster.listenerCount("island:ch1")).toBe(0);
    expect(broadcaster.activeConnectionCount("user:u1")).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    // Enforce per-key SSE limit (6 max -> 7th returns 429)
    const controllers: AbortController[] = [];
    for (let i = 0; i < 6; i++) {
      const c = new AbortController();
      controllers.push(c);
      const okRes = await createSseResponse({
        request: new Request("http://localhost/api/island/events", { signal: c.signal }),
        channel: "island:ch1",
        subscriberKey: "user:u2",
        broadcaster,
        getSnapshot: async () => ({ ok: true }),
      });
      expect(okRes.status).toBe(200);
    }

    const overLimit = await createSseResponse({
      request: new Request("http://localhost/api/island/events"),
      channel: "island:ch1",
      subscriberKey: "user:u2",
      broadcaster,
      getSnapshot: async () => ({ ok: true }),
    });
    expect(overLimit.status).toBe(429);

    for (const c of controllers) c.abort();
    broadcaster.clearAll();
  });

  it("retains IP failure counts within TTL window and enforces scoped rate limits", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 9; i++) {
      const r = recordIpFailure("198.51.100.10", t0 + i * 100);
      expect(r.locked).toBe(false);
    }
    const tenth = recordIpFailure("198.51.100.10", t0 + 1000);
    expect(tenth.locked).toBe(true);
    expect(isIpLocked("198.51.100.10", t0 + 2000).locked).toBe(true);
    // Expires after 15 minutes
    expect(isIpLocked("198.51.100.10", t0 + 16 * 60_000).locked).toBe(false);

    const opts = { maxAttempts: 5, windowMs: 5 * 60_000, lockoutMs: 5 * 60_000 };
    for (let i = 0; i < 4; i++) {
      const rec = recordScopedFailure("checkin_user", "u1", opts, t0);
      expect(rec.limited).toBe(false);
    }
    const fifth = recordScopedFailure("checkin_user", "u1", opts, t0 + 1000);
    expect(fifth.limited).toBe(true);
    expect(checkScopedRateLimit("checkin_user", "u1", t0 + 2000, opts.windowMs).limited).toBe(true);
    expect(
      checkScopedRateLimit("checkin_user", "u1", t0 + 6 * 60_000, opts.windowMs).limited,
    ).toBe(false);
  });
});
