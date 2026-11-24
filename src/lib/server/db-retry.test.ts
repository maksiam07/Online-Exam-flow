import { describe, expect, it, vi } from "vitest";
import { isTransientDbError, READ_OPERATIONS, withRetry } from "./db-retry";

describe("isTransientDbError", () => {
  it("recognises connection-level Prisma codes", () => {
    expect(isTransientDbError({ code: "P1001", message: "Can't reach database server" })).toBe(
      true,
    );
    expect(isTransientDbError({ code: "P1017" })).toBe(true);
    expect(isTransientDbError({ code: "P2002", message: "Unique constraint failed" })).toBe(false);
  });

  it("recognises dropped sockets and restarts by message, also in a cause chain", () => {
    expect(isTransientDbError(new Error("Connection terminated unexpectedly"))).toBe(true);
    expect(isTransientDbError({ type: "ErrorEvent", message: "" })).toBe(true);
    expect(
      isTransientDbError(
        new Error("driver adapter error", {
          cause: new Error("terminating connection due to administrator command"),
        }),
      ),
    ).toBe(true);
  });

  it("does not retry ordinary query errors", () => {
    expect(isTransientDbError(new Error('relation "Foo" does not exist'))).toBe(false);
    expect(isTransientDbError(new Error("Record to update not found."))).toBe(false);
    expect(isTransientDbError("boom")).toBe(false);
  });
});

describe("withRetry", () => {
  const noSleep = () => Promise.resolve();

  it("retries transient failures and returns the eventual result", async () => {
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("Connection terminated"))
      .mockResolvedValueOnce("ok");
    const onRetry = vi.fn();
    await expect(withRetry(fn, { sleep: noSleep, onRetry })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledWith(expect.any(Error), 1);
  });

  it("gives up after the configured retries", async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("ECONNRESET"));
    await expect(withRetry(fn, { sleep: noSleep, delaysMs: [1, 1] })).rejects.toThrow("ECONNRESET");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("never retries a non-transient error", async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("Unique constraint"));
    await expect(withRetry(fn, { sleep: noSleep })).rejects.toThrow("Unique constraint");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("waits the configured delays", async () => {
    const sleep = vi.fn(() => Promise.resolve());
    const fn = vi
      .fn<() => Promise<number>>()
      .mockRejectedValueOnce(new Error("socket hang up"))
      .mockRejectedValueOnce(new Error("socket hang up"))
      .mockResolvedValueOnce(1);
    await withRetry(fn, { sleep, delaysMs: [10, 20] });
    expect(sleep.mock.calls).toEqual([[10], [20]]);
  });
});

describe("READ_OPERATIONS", () => {
  it("contains reads only", () => {
    expect(READ_OPERATIONS.has("findMany")).toBe(true);
    for (const write of ["create", "update", "upsert", "delete", "createMany", "updateMany"]) {
      expect(READ_OPERATIONS.has(write)).toBe(false);
    }
  });
});
