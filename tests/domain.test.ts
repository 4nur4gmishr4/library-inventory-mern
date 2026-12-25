import { describe, it } from "node:test";
import { expect } from "./assert.ts";
import * as D from "../src/domain.ts";
const book = {
    id: "b1",
    title: "Algorithms",
    author: "Reader",
    isbn: "1234567890",
    category: "Science",
    copies: 1,
  },
  member = { id: "m1", name: "Test Reader", email: "test@example.test" };
const setup = () => D.upsertMember(D.upsertBook(D.empty(), book), member);
describe("library invariants", () => {
  it("validates empty state", () =>
    expect(D.validate(D.empty())).toEqual(D.empty()));
  it("trims and normalizes metadata", () =>
    expect(
      D.upsertBook(D.empty(), {
        ...book,
        isbn: "12-34 567890",
        title: " Algorithms ",
      }).books[0],
    ).toEqual(book));
  it("rejects duplicate ISBN and normalized email", () => {
    expect(() => D.upsertBook(setup(), { ...book, id: "b2" })).toThrow(
      "Duplicate ISBN",
    );
    expect(() =>
      D.upsertMember(setup(), {
        ...member,
        id: "m2",
        email: "TEST@example.test",
      }),
    ).toThrow("Duplicate member email");
  });
  it("rejects invalid copies and emails", () => {
    expect(() => D.upsertBook(D.empty(), { ...book, copies: 0 })).toThrow();
    expect(() =>
      D.upsertMember(D.empty(), { ...member, email: "bad" }),
    ).toThrow();
  });
  it("checks out exactly one available copy", () => {
    const s = D.checkout(setup(), "b1", "m1", D.today());
    expect(D.metrics(s)).toMatchObject({ available: 0, out: 1, overdue: 0 });
    expect(() => D.checkout(s, "b1", "m1", D.today())).toThrow("No copies");
  });
  it("rejects missing record or past due date", () => {
    expect(() => D.checkout(setup(), "absent", "m1", D.today())).toThrow();
    expect(() =>
      D.checkout(setup(), "b1", "m1", D.addDays(D.today(), -1)),
    ).toThrow();
  });
  it("returns once and reusable copy", () => {
    let s = D.checkout(setup(), "b1", "m1", D.today());
    const id = s.loans[0].id;
    s = D.returnLoan(s, id);
    expect(D.metrics(s).available).toBe(1);
    expect(() => D.returnLoan(s, id)).toThrow("already closed");
    expect(D.checkout(s, "b1", "m1", D.today()).loans).toHaveLength(2);
  });
  it("prevents deleting records with retained history", () => {
    let s = D.checkout(setup(), "b1", "m1", D.today());
    s = D.returnLoan(s, s.loans[0].id);
    expect(() => D.removeBook(s, "b1")).toThrow("history");
    expect(() => D.removeMember(s, "m1")).toThrow("history");
  });
  it("allows deleting unused records", () => {
    const s = D.removeMember(D.removeBook(setup(), "b1"), "m1");
    expect(s).toEqual(D.empty());
  });
  it("rejects reducing copies below active loans", () => {
    let s = D.upsertBook(setup(), { ...book, copies: 2 });
    s = D.checkout(s, "b1", "m1", D.today());
    s = D.checkout(s, "b1", "m1", D.today());
    expect(() => D.upsertBook(s, book)).toThrow("stock");
  });
  it("overdue excludes due today and returned", () => {
    const s = D.checkout(
      setup(),
      "b1",
      "m1",
      D.addDays(D.today(), -1),
      D.addDays(D.today(), -2),
    );
    expect(D.overdue(s)).toHaveLength(1);
    expect(D.overdue(D.returnLoan(s, s.loans[0].id))).toHaveLength(0);
  });
  it("rejects malformed and dangling imports", () => {
    expect(() => D.validate({ version: 2 })).toThrow();
    expect(() => D.validate({ ...D.empty(), books: [null] })).toThrow();
    expect(() =>
      D.validate({
        ...D.empty(),
        loans: [
          {
            id: "x",
            bookId: "no",
            memberId: "no",
            issued: D.today(),
            due: D.today(),
            returned: null,
          },
        ],
      }),
    ).toThrow();
  });
  it("rejects invalid date including leap-day overflow", () =>
    expect(() => D.checkout(setup(), "b1", "m1", "2099-02-29")).toThrow());
  it("roundtrips samples with real deterministic counts", () => {
    const s = D.sample();
    expect(D.validate(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(D.metrics(s)).toMatchObject({
      titles: 6,
      members: 3,
      out: 3,
      overdue: 1,
    });
  });
});
