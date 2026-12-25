import "./style.css";
import * as D from "./domain";
import { Store } from "./storage";
import { enableOffline, offlineLabel, offlineDetail } from "./offline";
type View = "overview" | "catalog" | "members" | "loans" | "settings";
const store = new Store();
const app = document.querySelector<HTMLDivElement>("#app")!,
  dialog = document.querySelector<HTMLDialogElement>("#dialog")!,
  notice = document.querySelector<HTMLDivElement>("#notice")!;
let state = D.empty(),
  view: View = "overview",
  query = "",
  filter = "all",
  page = 1,
  busy = false,
  ready = false,
  noticeTimer = 0;
const channel =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("stacks-library")
    : null;
const nav: Record<View, string> = {
  overview: "Overview",
  catalog: "Catalog",
  members: "Members",
  loans: "Circulation",
  settings: "Settings",
};
const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const fmt = (v: string) =>
  new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(v + "T00:00:00Z"));
const icon = (kind: string) =>
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  ({
    overview:
      '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    catalog: '<path d="M4 5h4v14H4zM9 5h4v14H9zM16 5l4-1 4 14-4 1z"/>',
    members:
      '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    loans: '<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4"/>',
    settings:
      '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="var(--surface)"/><circle cx="15" cy="12" r="2" fill="var(--surface)"/><circle cx="10" cy="18" r="2" fill="var(--surface)"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
    moon: '<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11z"/>',
  }[kind] ?? "") +
  "</svg>";
function button(label: string, action: string, cls = "", id = "") {
  return (
    '<button type="button" class="' +
    cls +
    '" data-action="' +
    action +
    '"' +
    (id ? ' data-id="' + esc(id) + '"' : "") +
    ">" +
    esc(label) +
    "</button>"
  );
}
function flash(message: string, error = false) {
  notice.textContent = message;
  notice.className = error ? "visible error" : "visible";
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => (notice.className = ""), 6500);
}
function showError(e: unknown) {
  flash(e instanceof Error ? e.message : "Unable to save changes.", true);
}
function theme() {
  try {
    return (
      localStorage.getItem("stacks-theme") ??
      (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light")
    );
  } catch {
    return "light";
  }
}
function applyTheme(t: string) {
  document.documentElement.dataset.theme = t === "dark" ? "dark" : "light";
  try {
    localStorage.setItem("stacks-theme", t);
  } catch {
    /* still works */
  }
}
applyTheme(theme());
function shell(content: string) {
  return `<div class="layout"><aside class="sidebar"><div class="brand"><span class="mark"><i></i><i></i><i></i></span><div><strong>stacks<span>.</span></strong><small>Library Inventory</small></div></div><div class="workspace-label">WORKSPACE</div><nav aria-label="Main navigation">${Object.entries(
    nav,
  )
    .map(
      ([k, v]) =>
        `<button data-action="nav" data-id="${k}" class="nav ${view === k ? "selected" : ""}" ${view === k ? 'aria-current="page"' : ""}>${icon(k)}<span>${v}</span></button>`,
    )
    .join(
      "",
    )}</nav><div class="sidebar-bottom"><div class="local"><span></span><div><b>Local workspace</b><small>Data stays on this device</small></div></div><button class="theme" data-action="theme">${icon(document.documentElement.dataset.theme === "dark" ? "sun" : "moon")}<span>Switch theme</span></button></div></aside><div class="workspace"><header class="topbar"><div class="crumb">Workspace <span>/</span> <b>${nav[view]}</b></div><span class="badge local-badge"><i></i> <span data-offline-status aria-live="polite">${offlineLabel()}</span></span></header><main id="main" tabindex="-1">${content}</main><footer>Stacks <span>·</span> Maintained by Anurag Mishra</footer></div></div>`;
}
function heading(label: string, desc: string, actions = "") {
  return `<div class="heading"><div><div class="eyebrow">LIBRARY / ${nav[view].toUpperCase()}</div><h1>${label}</h1><p>${desc}</p></div><div class="actions">${actions}</div></div>`;
}
function emptyState(title: string, desc: string, action = "") {
  return `<div class="empty"><div class="empty-mark"><span></span><span></span><span></span></div><h3>${title}</h3><p>${desc}</p>${action}</div>`;
}
function panel(title: string, description: string, content: string) {
  return `<section class="panel"><div class="panel-head"><div><h2>${title}</h2><p>${description}</p></div></div>${content}</section>`;
}
function badge(label: string, kind = "") {
  return `<span class="badge ${kind}">${esc(label)}</span>`;
}
let bookNames = new Map<string, string>(),
  memberNames = new Map<string, string>(),
  bookCounts = new Map<string, number>(),
  memberCounts = new Map<string, number>();
function refreshIndexes() {
  bookNames = new Map(state.books.map((b) => [b.id, b.title]));
  memberNames = new Map(state.members.map((m) => [m.id, m.name]));
  bookCounts = new Map();
  memberCounts = new Map();
  for (const l of state.loans)
    if (!l.returned) {
      bookCounts.set(l.bookId, (bookCounts.get(l.bookId) ?? 0) + 1);
      memberCounts.set(l.memberId, (memberCounts.get(l.memberId) ?? 0) + 1);
    }
}
function bookName(b: string) {
  return bookNames.get(b) ?? "Unknown book";
}
function memberName(m: string) {
  return memberNames.get(m) ?? "Unknown member";
}
function available(b: D.Book) {
  return b.copies - (bookCounts.get(b.id) ?? 0);
}
function loanStatus(l: D.Loan) {
  return l.returned ? "Returned" : l.due < D.today() ? "Overdue" : "On loan";
}
function overview() {
  const m = D.metrics(state),
    recent = [...state.loans].reverse().slice(0, 5),
    overdue = D.overdue(state)
      .sort((a, b) => a.due.localeCompare(b.due))
      .slice(0, 5);
  return (
    heading(
      "Library overview",
      "A clear view of your collection and circulation.",
      button("Add book", "new-book", "secondary") +
        button("Check out book", "checkout", "primary"),
    ) +
    `<div class="metrics">${[
      ["Titles", m.titles, "Catalog records"],
      ["Available", m.available, `of ${m.copies} total copies`],
      ["On loan", m.out, "Active checkouts"],
      ["Overdue", m.overdue, "Past due date"],
    ]
      .map(
        ([label, count, desc]) =>
          `<article class="metric"><p>${label}</p><strong>${count}</strong><small>${desc}</small></article>`,
      )
      .join(
        "",
      )}</div><section class="panel occupancy"><div><h2>Collection availability</h2><p>${m.available} available copies · ${m.out} on loan</p></div><div class="bar" role="img" aria-label="${m.out} of ${m.copies} copies on loan"><span style="width:${m.copies ? (m.out / m.copies) * 100 : 0}%"></span></div><div class="legend"><span><i></i> Available</span><span><i></i> On loan</span></div></section><div class="dashboard-grid">${panel("Recent circulation", "Latest checkout records", recent.length ? `<div class="activity-list">${recent.map((l) => `<div><div><b>${esc(bookName(l.bookId))}</b><small>${esc(memberName(l.memberId))} · ${fmt(l.issued)}</small></div>${badge(loanStatus(l), l.returned ? "ok" : l.due < D.today() ? "danger" : "")}</div>`).join("")}</div>` : emptyState("No circulation yet", "Issue a book when your catalog and members are ready."))}${panel("Needs attention", "Overdue loans, earliest first", overdue.length ? `<div class="activity-list">${overdue.map((l) => `<div><div><b>${esc(bookName(l.bookId))}</b><small>${esc(memberName(l.memberId))} · Due ${fmt(l.due)}</small></div>${button("Return", "return", "link", l.id)}</div>`).join("")}</div>` : emptyState("Nothing overdue", "All active loans are within their due dates."))}</div>${!state.books.length && !state.members.length && !state.loans.length ? `<section class="sample"><div><h3>Start with a blank library</h3><p>Or explore with clearly labeled demonstration records. No sample data is added automatically.</p></div>${button("Load sample data", "sample", "secondary")}</section>` : ""}`
  );
}
const includes = (...values: string[]) =>
  values.join(" ").toLowerCase().includes(query.toLowerCase());
function listControls(options: [string, string][], placeholder: string) {
  return `<div class="list-controls"><label class="search"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input id="search" type="search" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(query)}"></label><label class="sr-only" for="filter">Filter records</label><select id="filter">${options.map(([k, v]) => `<option value="${k}" ${filter === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>`;
}
function paging(total: number) {
  const pages = Math.max(1, Math.ceil(total / 10));
  page = Math.min(page, pages);
  return `<div class="pagination"><span>${total ? (page - 1) * 10 + 1 + "–" + Math.min(page * 10, total) : "0"} of ${total}</span><div>${button("Previous", "prev", "secondary")}<span>Page ${page} / ${pages}</span>${button("Next", "next", "secondary")}</div></div>`;
}
function table<T>(
  headers: string[],
  rows: T[],
  row: (item: T) => string,
  total: number,
) {
  const p = paging(total);
  return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => '<th scope="col">' + h + "</th>").join("")}</tr></thead><tbody>${
    rows
      .slice((page - 1) * 10, page * 10)
      .map(row)
      .join("") ||
    `<tr><td colspan="${headers.length}">${emptyState("No matching records", "Try another search or filter.")}</td></tr>`
  }</tbody></table></div>${p}`;
}
function catalog() {
  const books = state.books.filter(
    (b) =>
      includes(b.title, b.author, b.isbn, b.category) &&
      (filter === "all" ||
        (filter === "available" && available(b) > 0) ||
        (filter === "unavailable" && available(b) === 0)),
  );
  return (
    heading(
      "Catalog",
      "Manage titles, authors and physical copies.",
      button("Add book", "new-book", "primary"),
    ) +
    `<section class="panel">${listControls(
      [
        ["all", "All books"],
        ["available", "Available"],
        ["unavailable", "Unavailable"],
      ],
      "Search title, author, ISBN…",
    )}${
      !state.books.length
        ? emptyState(
            "Your catalog is empty",
            "Add your first book to track stock and circulation.",
            button("Add book", "new-book", "primary"),
          )
        : table(
            ["Title", "Category", "ISBN", "Available", "Actions"],
            books,
            (b) =>
              `<tr><td><strong>${esc(b.title)}</strong><small>${esc(b.author)}</small></td><td>${esc(b.category || "—")}</td><td class="mono">${esc(b.isbn || "—")}</td><td>${badge(available(b) + " / " + b.copies, available(b) ? "ok" : "danger")}</td><td><div class="row-actions">${button("Edit", "edit-book", "link", b.id)}${button("Delete", "delete-book", "link", b.id)}</div></td></tr>`,
            books.length,
          )
    }</section>`
  );
}
function members() {
  const ms = state.members.filter(
    (m) =>
      includes(m.name, m.email) &&
      (filter === "all" ||
        (filter === "active" && (memberCounts.get(m.id) ?? 0) > 0) ||
        (filter === "none" && (memberCounts.get(m.id) ?? 0) === 0)),
  );
  return (
    heading(
      "Members",
      "Maintain borrower records and view active loans.",
      button("Add member", "new-member", "primary"),
    ) +
    `<section class="panel">${listControls(
      [
        ["all", "All members"],
        ["active", "With loans"],
        ["none", "No active loans"],
      ],
      "Search member name, email…",
    )}${
      !state.members.length
        ? emptyState(
            "No members yet",
            "Register a borrower before issuing books.",
            button("Add member", "new-member", "primary"),
          )
        : table(
            ["Name", "Email", "Active loans", "Actions"],
            ms,
            (m) =>
              `<tr><td><strong>${esc(m.name)}</strong></td><td>${esc(m.email || "—")}</td><td>${memberCounts.get(m.id) ?? 0}</td><td><div class="row-actions">${button("Edit", "edit-member", "link", m.id)}${button("Delete", "delete-member", "link", m.id)}</div></td></tr>`,
            ms.length,
          )
    }</section>`
  );
}
function loans() {
  const ls = [...state.loans]
    .reverse()
    .filter(
      (l) =>
        includes(bookName(l.bookId), memberName(l.memberId)) &&
        (filter === "all" ||
          (filter === "active" && !l.returned) ||
          (filter === "overdue" && loanStatus(l) === "Overdue") ||
          (filter === "returned" && !!l.returned)),
    );
  return (
    heading(
      "Circulation",
      "Issue, track and return books.",
      button("Check out book", "checkout", "primary"),
    ) +
    `<section class="panel">${listControls(
      [
        ["all", "All loans"],
        ["active", "On loan"],
        ["overdue", "Overdue"],
        ["returned", "Returned"],
      ],
      "Search book or member…",
    )}${
      !state.loans.length
        ? emptyState(
            "No loans recorded",
            "Check out a book to begin circulation.",
            button("Check out book", "checkout", "primary"),
          )
        : table(
            ["Book / borrower", "Issued", "Due date", "Status", "Actions"],
            ls,
            (l) =>
              `<tr><td><strong>${esc(bookName(l.bookId))}</strong><small>${esc(memberName(l.memberId))}</small></td><td>${fmt(l.issued)}</td><td>${fmt(l.due)}</td><td>${badge(loanStatus(l), l.returned ? "ok" : l.due < D.today() ? "danger" : "")}${l.returned ? `<small>${fmt(l.returned)}</small>` : ""}</td><td>${l.returned ? "—" : button("Return", "return", "link", l.id)}</td></tr>`,
            ls.length,
          )
    }</section>`
  );
}
function settings() {
  return (
    heading("Settings", "Control appearance and keep your local data safe.") +
    `<div class="settings-list">${panel("Appearance", "Choose a comfortable reading environment.", `<div class="setting-row"><div><b>Color theme</b><p>Light and dark mode are saved in this browser.</p></div>${button("Switch theme", "theme", "secondary")}</div>`)}${panel("Backup & restore", "Backups include books, members and circulation history.", `<div class="setting-row"><div><b>Export library</b><p>Download a JSON backup. Keep it private.</p></div>${button("Export JSON", "export", "secondary")}</div><div class="setting-row"><div><b>Restore from backup</b><p>Review and confirm before replacing all records.</p></div><label class="button secondary upload">Choose JSON<input id="import" type="file" accept=".json,application/json"></label></div>`)}${panel("Data storage", "No account, server, analytics or external data transfer.", `<div class="setting-row"><div><b>Clear local records</b><p>Permanently removes this library from this browser. Export first.</p></div>${button("Clear library", "clear", "danger-button")}</div>`)}${panel("Offline access", "Install Stacks from your browser if it offers an install option.", `<div class="setting-row"><div><b data-offline-status>${offlineLabel()}</b><p data-offline-detail>${offlineDetail()}</p></div></div>`)}</div>`
  );
}
function render(focus = false) {
  if (!ready) {
    app.innerHTML = shell(
      '<section class="panel empty"><h2>Opening library…</h2><p>Loading local storage.</p></section>',
    );
    return;
  }
  refreshIndexes();
  app.innerHTML = shell(
    { overview, catalog, members, loans, settings }[view](),
  );
  if (focus) document.querySelector<HTMLElement>("#main")?.focus();
  const pagination = app.querySelector(".pagination");
  if (pagination) {
    const total = Number(
      pagination.firstElementChild?.textContent?.split("of ").at(-1),
    );
    (app.querySelector("[data-action=prev]") as HTMLButtonElement).disabled =
      page <= 1;
    (app.querySelector("[data-action=next]") as HTMLButtonElement).disabled =
      page >= Math.max(1, Math.ceil(total / 10));
  }
}
async function mutate(change: (s: D.State) => D.State, message: string) {
  if (busy) return false;
  busy = true;
  try {
    state = await store.update(change);
    channel?.postMessage("changed");
    flash(message);
    render();
    return true;
  } catch (e) {
    showError(e);
    return false;
  } finally {
    busy = false;
  }
}
function modal(
  title: string,
  desc: string,
  body: string,
  onSubmit: (data: FormData) => Promise<boolean>,
  submit = "Save",
  danger = false,
) {
  const previously = document.activeElement as HTMLElement | null;
  dialog.innerHTML = `<form id="form"><div class="dialog-head"><div><h2 id="dialog-title">${esc(title)}</h2><p>${esc(desc)}</p></div><button type="button" data-close aria-label="Close dialog" class="close">×</button></div><div class="dialog-body">${body}<p id="form-error" role="alert"></p></div><div class="dialog-footer"><button type="button" data-close class="secondary">Cancel</button><button type="submit" class="${danger ? "danger-button" : "primary"}">${esc(submit)}</button></div></form>`;
  dialog.setAttribute("aria-labelledby", "dialog-title");
  dialog
    .querySelectorAll("[data-close]")
    .forEach((b) => b.addEventListener("click", () => dialog.close()));
  dialog.addEventListener(
    "close",
    () => {
      if (previously?.isConnected) previously.focus();
      else document.querySelector<HTMLElement>("#main")?.focus();
    },
    { once: true },
  );
  dialog.querySelector("form")!.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const btn = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
    btn.disabled = true;
    try {
      if (await onSubmit(new FormData(form))) dialog.close();
      else
        dialog.querySelector("#form-error")!.textContent = notice.textContent;
    } catch (e) {
      dialog.querySelector("#form-error")!.textContent =
        e instanceof Error ? e.message : "Unable to complete action.";
    } finally {
      btn.disabled = false;
    }
  });
  dialog.showModal();
}
const field = (label: string, name: string, value = "", attrs = "") =>
  `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
function bookModal(book?: D.Book) {
  modal(
    book ? "Edit book" : "Add a book",
    "Track a title and the number of physical copies.",
    field("Title", "title", book?.title, 'required maxlength="160" autofocus') +
      field("Author", "author", book?.author, 'required maxlength="120"') +
      field("ISBN (optional)", "isbn", book?.isbn, 'maxlength="32"') +
      field(
        "Category (optional)",
        "category",
        book?.category,
        'maxlength="80"',
      ) +
      field(
        "Total copies",
        "copies",
        String(book?.copies ?? 1),
        'type="number" required min="1" max="9999" step="1"',
      ),
    (data) =>
      mutate(
        (s) => {
          if (book && !s.books.some((b) => b.id === book.id))
            throw Error("This book was removed in another tab.");
          return D.upsertBook(s, {
            id: book?.id ?? D.id(),
            title: String(data.get("title")),
            author: String(data.get("author")),
            isbn: String(data.get("isbn")),
            category: String(data.get("category")),
            copies: Number(data.get("copies")),
          });
        },
        book ? "Book updated." : "Book added.",
      ),
  );
}
function memberModal(member?: D.Member) {
  modal(
    member ? "Edit member" : "Add a member",
    "Record a name and optional contact email.",
    field("Name", "name", member?.name, 'required maxlength="120" autofocus') +
      field(
        "Email (optional)",
        "email",
        member?.email,
        'type="email" maxlength="200"',
      ),
    (data) =>
      mutate(
        (s) => {
          if (member && !s.members.some((m) => m.id === member.id))
            throw Error("This member was removed in another tab.");
          return D.upsertMember(s, {
            id: member?.id ?? D.id(),
            name: String(data.get("name")),
            email: String(data.get("email")),
          });
        },
        member ? "Member updated." : "Member added.",
      ),
  );
}
function checkoutModal() {
  const books = state.books.filter((b) => available(b) > 0);
  if (!books.length || !state.members.length) {
    flash("Add an available book and a member before checking out.", true);
    return;
  }
  modal(
    "Check out book",
    "Assign an available physical copy to a member.",
    `<label>Book<select name="book" required autofocus>${books.map((b) => `<option value="${esc(b.id)}">${esc(b.title)} (${available(b)} available)</option>`).join("")}</select></label><label>Member<select name="member" required>${state.members.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join("")}</select></label>` +
      field(
        "Due date",
        "due",
        D.addDays(D.today(), 14),
        `type="date" required min="${D.today()}"`,
      ),
    (data) =>
      mutate(
        (s) =>
          D.checkout(
            s,
            String(data.get("book")),
            String(data.get("member")),
            String(data.get("due")),
          ),
        "Book checked out.",
      ),
    "Check out",
  );
}
function confirm(
  title: string,
  desc: string,
  fn: (s: D.State) => D.State,
  message: string,
  submit = "Confirm",
  danger = true,
) {
  modal(title, desc, "", () => mutate(fn, message), submit, danger);
}
app.addEventListener("click", (e) => {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>(
    "button[data-action]",
  );
  if (!target) return;
  const a = target.dataset.action,
    k = target.dataset.id ?? "";
  switch (a) {
    case "nav":
      view = k as View;
      query = "";
      filter = "all";
      page = 1;
      render(true);
      break;
    case "theme":
      applyTheme(
        document.documentElement.dataset.theme === "dark" ? "light" : "dark",
      );
      render();
      app.querySelector<HTMLButtonElement>("[data-action=theme]")?.focus();
      break;
    case "prev":
      page--;
      render();
      break;
    case "next":
      page++;
      render();
      break;
    case "new-book":
      bookModal();
      break;
    case "edit-book":
      bookModal(state.books.find((b) => b.id === k));
      break;
    case "new-member":
      memberModal();
      break;
    case "edit-member":
      memberModal(state.members.find((m) => m.id === k));
      break;
    case "delete-book":
      confirm(
        "Delete book",
        "Books with circulation history are preserved.",
        (s) => D.removeBook(s, k),
        "Book deleted.",
        "Delete",
      );
      break;
    case "delete-member":
      confirm(
        "Delete member",
        "Members with circulation history are preserved.",
        (s) => D.removeMember(s, k),
        "Member deleted.",
        "Delete",
      );
      break;
    case "checkout":
      checkoutModal();
      break;
    case "return":
      confirm(
        "Return book",
        "Mark this loan as returned today and release its copy.",
        (s) => D.returnLoan(s, k),
        "Book returned.",
        "Return",
        false,
      );
      break;
    case "sample":
      confirm(
        "Load sample data",
        "Adds six sample titles, three fictional borrowers and example loans to an empty library.",
        (s) => {
          if (s.books.length || s.members.length || s.loans.length)
            throw Error("Sample data requires an empty library.");
          return D.sample();
        },
        "Sample data loaded.",
        "Load sample",
        false,
      );
      break;
    case "clear":
      confirm(
        "Clear all local records?",
        "This cannot be undone without a backup. All books, members and loans will be removed.",
        () => D.empty(),
        "Local library cleared.",
        "Clear all",
      );
      break;
    case "export": {
      const blob = new Blob([JSON.stringify(state, null, 2)], {
          type: "application/json",
        }),
        url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = "stacks-backup-" + D.today() + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      flash("Backup exported.");
      break;
    }
  }
});
app.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === "search") {
    const pos = t.selectionStart;
    query = t.value;
    page = 1;
    render();
    const n = document.querySelector<HTMLInputElement>("#search");
    n?.focus();
    try {
      if (pos !== null) n?.setSelectionRange(pos, pos);
    } catch {
      /* search input */
    }
  }
});
app.addEventListener("change", async (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === "filter") {
    filter = t.value;
    page = 1;
    render();
    document.querySelector("#filter")?.dispatchEvent(new Event("focus"));
    document.querySelector<HTMLElement>("#filter")?.focus();
  }
  if (t.id === "import") {
    const file = t.files?.[0];
    t.value = "";
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw Error("Backup exceeds 10 MB.");
      const imported = D.validate(JSON.parse(await file.text()));
      confirm(
        "Replace the local library?",
        `Restore ${imported.books.length} titles, ${imported.members.length} members and ${imported.loans.length} loans. Existing records will be replaced.`,
        () => imported,
        "Backup restored.",
        "Replace library",
      );
    } catch (e) {
      showError(e);
    }
  }
});
channel?.addEventListener("message", async () => {
  try {
    state = await store.read();
    render();
  } catch (e) {
    showError(e);
  }
});
render();
store
  .read()
  .then((s) => {
    state = s;
    ready = true;
    render();
  })
  .catch((e) => {
    app.innerHTML = shell(
      '<section class="panel empty"><h2>Storage unavailable</h2><p>Local storage could not be opened. Check browser permissions and reload. No changes were made.</p></section>',
    );
    showError(e);
  });

void enableOffline();
