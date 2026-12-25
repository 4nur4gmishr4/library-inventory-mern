export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  copies: number;
}
export interface Member {
  id: string;
  name: string;
  email: string;
}
export interface Loan {
  id: string;
  bookId: string;
  memberId: string;
  issued: string;
  due: string;
  returned: string | null;
}
export interface State {
  version: 1;
  books: Book[];
  members: Member[];
  loans: Loan[];
}
export const empty = (): State => ({
  version: 1,
  books: [],
  members: [],
  loans: [],
});
export const today = () => localDate(new Date());
export function localDate(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return localDate(dt);
}
export const id = () => crypto.randomUUID();
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
const string = (v: unknown, max: number) =>
  typeof v === "string" && v.length <= max && v === v.trim();
const nonempty = (v: unknown, max: number) =>
  string(v, max) && (v as string).length > 0;
const identifier = (v: unknown) =>
  nonempty(v, 80) && /^[a-zA-Z0-9_-]+$/.test(v as string);
export const normalizeISBN = (v: string) =>
  v.replace(/[\s-]/g, "").toUpperCase();
function date(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function unique<T>(list: T[], key: (r: T) => string, kind: string) {
  const keys = new Set<string>();
  for (const row of list) {
    const k = key(row);
    ensure(!keys.has(k), `Duplicate ${kind}.`);
    keys.add(k);
  }
}
export function validate(value: unknown): State {
  ensure(object(value) && value.version === 1, "Unsupported backup format.");
  const { books, members, loans } = value;
  ensure(
    Array.isArray(books) && Array.isArray(members) && Array.isArray(loans),
    "Backup collections are missing.",
  );
  ensure(
    books.length <= 10000 && members.length <= 10000 && loans.length <= 50000,
    "Backup exceeds storage limits.",
  );
  const b: Book[] = books.map((r) => {
    ensure(
      object(r) &&
        identifier(r.id) &&
        nonempty(r.title, 160) &&
        nonempty(r.author, 120) &&
        string(r.isbn, 32) &&
        string(r.category, 80) &&
        Number.isInteger(r.copies) &&
        typeof r.copies === "number" &&
        r.copies >= 1 &&
        r.copies <= 9999,
      "Invalid book data.",
    );
    return {
      id: r.id as string,
      title: r.title as string,
      author: r.author as string,
      isbn: normalizeISBN(r.isbn as string),
      category: r.category as string,
      copies: r.copies,
    };
  });
  const m: Member[] = members.map((r) => {
    ensure(
      object(r) &&
        identifier(r.id) &&
        nonempty(r.name, 120) &&
        string(r.email, 200) &&
        (!r.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email as string)),
      "Invalid member data.",
    );
    return {
      id: r.id as string,
      name: r.name as string,
      email: (r.email as string).toLowerCase(),
    };
  });
  unique(b, (r) => r.id, "book ID");
  unique(m, (r) => r.id, "member ID");
  unique(
    b.filter((r) => r.isbn),
    (r) => r.isbn,
    "ISBN",
  );
  unique(
    m.filter((r) => r.email),
    (r) => r.email,
    "member email",
  );
  const bm = new Map(b.map((r) => [r.id, r])),
    mm = new Set(m.map((r) => r.id));
  const l: Loan[] = loans.map((r) => {
    ensure(
      object(r) &&
        identifier(r.id) &&
        typeof r.bookId === "string" &&
        bm.has(r.bookId) &&
        typeof r.memberId === "string" &&
        mm.has(r.memberId) &&
        date(r.issued) &&
        date(r.due) &&
        r.due >= r.issued &&
        r.issued <= today() &&
        (r.returned === null ||
          (date(r.returned) &&
            r.returned >= r.issued &&
            r.returned <= today())),
      "Invalid loan data.",
    );
    return {
      id: r.id as string,
      bookId: r.bookId,
      memberId: r.memberId,
      issued: r.issued,
      due: r.due,
      returned: r.returned as string | null,
    };
  });
  unique(l, (r) => r.id, "loan ID");
  const counts = new Map<string, number>();
  for (const row of l)
    if (!row.returned) {
      const count = (counts.get(row.bookId) ?? 0) + 1;
      ensure(count <= bm.get(row.bookId)!.copies, "Active loans exceed stock.");
      counts.set(row.bookId, count);
    }
  return { version: 1, books: b, members: m, loans: l };
}
export function active(s: State, bookId?: string) {
  return s.loans.filter((l) => !l.returned && (!bookId || l.bookId === bookId));
}
export const available = (s: State, b: Book) =>
  b.copies - active(s, b.id).length;
export const overdue = (s: State, now = today()) =>
  active(s).filter((l) => l.due < now);
export function upsertBook(s: State, b: Book) {
  const clean = {
    ...b,
    title: b.title.trim(),
    author: b.author.trim(),
    isbn: normalizeISBN(b.isbn),
    category: b.category.trim(),
  };
  const idx = s.books.findIndex((r) => r.id === b.id);
  if (idx < 0) s.books.push(clean);
  else s.books[idx] = clean;
  return validate(s);
}
export function upsertMember(s: State, m: Member) {
  const clean = {
    ...m,
    name: m.name.trim(),
    email: m.email.trim().toLowerCase(),
  };
  const idx = s.members.findIndex((r) => r.id === m.id);
  if (idx < 0) s.members.push(clean);
  else s.members[idx] = clean;
  return validate(s);
}
export function removeBook(s: State, bookId: string) {
  ensure(
    !s.loans.some((r) => r.bookId === bookId),
    "Books with circulation history cannot be deleted.",
  );
  s.books = s.books.filter((r) => r.id !== bookId);
  return validate(s);
}
export function removeMember(s: State, memberId: string) {
  ensure(
    !s.loans.some((r) => r.memberId === memberId),
    "Members with circulation history cannot be deleted.",
  );
  s.members = s.members.filter((r) => r.id !== memberId);
  return validate(s);
}
export function checkout(
  s: State,
  bookId: string,
  memberId: string,
  due: string,
  issued = today(),
) {
  const b = s.books.find((r) => r.id === bookId);
  ensure(
    b && s.members.some((r) => r.id === memberId),
    "Select an existing book and member.",
  );
  ensure(available(s, b) > 0, "No copies available.");
  ensure(date(due) && due >= issued, "Due date cannot precede issue date.");
  s.loans.push({ id: id(), bookId, memberId, issued, due, returned: null });
  return validate(s);
}
export function returnLoan(s: State, loanId: string, now = today()) {
  const l = s.loans.find((r) => r.id === loanId);
  ensure(l && !l.returned, "This loan is already closed or unavailable.");
  l.returned = now;
  return validate(s);
}
export function metrics(s: State) {
  const copies = s.books.reduce((n, b) => n + b.copies, 0),
    out = active(s).length;
  return {
    titles: s.books.length,
    copies,
    members: s.members.length,
    out,
    available: copies - out,
    overdue: overdue(s).length,
  };
}
export function sample(): State {
  const books: Book[] = [
    [
      "The Pragmatic Programmer",
      "Andrew Hunt & David Thomas",
      "9780135957059",
      "Technology",
      3,
    ],
    ["Clean Code", "Robert C. Martin", "9780132350884", "Technology", 2],
    [
      "The Design of Everyday Things",
      "Don Norman",
      "9780465050659",
      "Design",
      4,
    ],
    ["The Hobbit", "J.R.R. Tolkien", "9780547928227", "Fiction", 3],
    [
      "A Brief History of Time",
      "Stephen Hawking",
      "9780553380163",
      "Science",
      2,
    ],
    ["Atomic Habits", "James Clear", "9780735211292", "Non-fiction", 2],
  ].map(([title, author, isbn, category, copies], i) => ({
    id: "sample-book-" + i,
    title: String(title),
    author: String(author),
    isbn: String(isbn),
    category: String(category),
    copies: Number(copies),
  }));
  const members: Member[] = [
    "Sample Reader A",
    "Sample Reader B",
    "Sample Reader C",
  ].map((name, i) => ({ id: "sample-member-" + i, name, email: "" }));
  const s: State = { version: 1, books, members, loans: [] };
  checkout(
    s,
    books[0].id,
    members[0].id,
    addDays(today(), -1),
    addDays(today(), -15),
  );
  checkout(s, books[2].id, members[1].id, addDays(today(), 10));
  checkout(s, books[4].id, members[2].id, addDays(today(), 14));
  return s;
}
