/* Armazenamento local: favoritos ficam no IndexedDB deste navegador. */
const CineStorage = (() => {
  const DB_NAME = "cinehub-local";
  const STORE = "favorites";
  let dbPromise;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "key" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return dbPromise;
  }

  async function getAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  async function toggle(item) {
    const db = await openDB();
    const key = `${item.media_type}-${item.id}`;
    const exists = (await getAll()).some(entry => entry.key === key);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      if (exists) store.delete(key);
      else store.put({ key, ...item });
      tx.oncomplete = () => resolve(!exists);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function has(mediaType, id) {
    const all = await getAll();
    return all.some(item => item.key === `${mediaType}-${id}`);
  }

  return { getAll, toggle, has };
})();
