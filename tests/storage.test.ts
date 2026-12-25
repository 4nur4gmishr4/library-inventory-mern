import "fake-indexeddb/auto";
import { describe, it } from "node:test";
import { expect } from "./assert.ts";
import { Store } from "../src/storage.ts";
import * as D from "../src/domain.ts";
const book = {
    id: "b1",
    title: "Book",
    author: "Author",
    isbn: "",
    category: "",
    copies: 1,
  },
  member = { id: "m1", name: "Reader", email: "" };
describe("IndexedDB transaction boundary", () => {
  it("persists across separate storage instances", async () => {
    const n = crypto.randomUUID(),
      s = new Store(n);
    await s.update((x) => D.upsertBook(x, book));
    s.close();
    const t = new Store(n);
    expect((await t.read()).books).toEqual([book]);
    t.close();
  });
  it("rolls back invalid updates and invalid restore", async () => {
    const s = new Store(crypto.randomUUID());
    await s.update((x) => D.upsertBook(x, book));
    await expect(
      s.update((x) => D.upsertBook(x, { ...book, copies: -1 })),
    ).rejects.toThrow();
    await expect(
      s.update(
        () =>
          ({
            version: 1,
            books: [],
            members: [],
            loans: [{}],
          }) as unknown as D.State,
      ),
    ).rejects.toThrow();
    expect((await s.read()).books).toEqual([book]);
    s.close();
  });
  it("serializes concurrent checkouts across independent stores", async () => {
    const n = crypto.randomUUID(),
      a = new Store(n),
      b = new Store(n);
    await a.update((s) => D.upsertMember(D.upsertBook(s, book), member));
    const outcomes = await Promise.allSettled([
      a.update((s) => D.checkout(s, "b1", "m1", D.today())),
      b.update((s) => D.checkout(s, "b1", "m1", D.today())),
    ]);
    expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await a.read()).loans).toHaveLength(1);
    a.close();
    b.close();
  });
  it("atomically replaces a backup", async () => {
    const s = new Store(crypto.randomUUID());
    await s.update((x) => D.upsertBook(x, book));
    const backup = D.sample();
    await s.update(() => backup);
    expect(await s.read()).toEqual(backup);
    s.close();
  });
});
