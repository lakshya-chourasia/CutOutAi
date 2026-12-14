// Native IndexedDB File Vault for optionally caching copies of recent files (up to 25 MB per file)
const DB_NAME = 'cutoutai_file_vault_v1';
const STORE_NAME = 'files';
const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB cap per file

function openVaultDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function makeFileKey(name, size) {
  return `${name}::${size}`;
}

export async function saveFileCopy(file) {
  if (!file || file.size > MAX_FILE_BYTES) return false;
  try {
    const db = await openVaultDb();
    const id = makeFileKey(file.name, file.size);
    const record = {
      id,
      name: file.name,
      size: file.size,
      type: file.type || 'application/octet-stream',
      blob: file,
      ts: Date.now(),
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // Prune older entries beyond 12 files
    const all = await listFileCopies();
    if (all.length > 12) {
      const toDelete = all.slice(12);
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        toDelete.forEach((item) => store.delete(item.id));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function getFileCopy(id) {
  try {
    const db = await openVaultDb();
    const rec = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!rec?.blob) return null;
    return new File([rec.blob], rec.name, { type: rec.type || rec.blob.type });
  } catch {
    return null;
  }
}

export async function listFileCopies() {
  try {
    const db = await openVaultDb();
    const list = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list
      .map(({ id, name, size, type, ts }) => ({ id, name, size, type, ts }))
      .sort((a, b) => b.ts - a.ts);
  } catch {
    return [];
  }
}

export async function deleteFileCopy(id) {
  try {
    const db = await openVaultDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function clearFileVault() {
  try {
    const db = await openVaultDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function getVaultUsageBytes() {
  const items = await listFileCopies();
  return items.reduce((acc, item) => acc + (item.size || 0), 0);
}
