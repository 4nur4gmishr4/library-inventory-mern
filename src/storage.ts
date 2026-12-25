import { empty, validate, type State } from "./domain.ts";
export class Store {
  private db?: IDBDatabase;
  private name: string;
  constructor(name = "library-inventory-v2") {
    this.name = name;
  }
  async open() {
    if (this.db) return this.db;
    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(this.name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("library");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () =>
        reject(Error("Close other library tabs to continue."));
    });
    this.db.onversionchange = () => {
      this.db?.close();
      this.db = undefined;
    };
    return this.db;
  }
  async read() {
    const db = await this.open();
    return new Promise<State>((resolve, reject) => {
      const req = db
        .transaction("library", "readonly")
        .objectStore("library")
        .get("state");
      req.onsuccess = () => {
        try {
          resolve(req.result === undefined ? empty() : validate(req.result));
        } catch (e) {
          reject(e);
        }
      };
      req.onerror = () => reject(req.error);
    });
  }
  async update(change: (s: State) => State) {
    const db = await this.open();
    return new Promise<State>((resolve, reject) => {
      const tx = db.transaction("library", "readwrite");
      const store = tx.objectStore("library");
      const req = store.get("state");
      let result: State;
      let error: unknown;
      req.onsuccess = () => {
        try {
          result = validate(
            change(req.result === undefined ? empty() : validate(req.result)),
          );
          store.put(result, "state");
        } catch (e) {
          error = e;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () =>
        reject(error ?? tx.error ?? Error("Changes could not be saved."));
      tx.onerror = () => reject(tx.error);
    });
  }
  close() {
    this.db?.close();
    this.db = undefined;
  }
}
