// Client-side IndexedDB Asset Vault (Max 20 Audio, 20 SRT & 20 Text Items FIFO)
// Ensures audio, subtitle, and voiceline text files persist across page reloads and stay linked by linkId.

export interface StoredAudioItem {
  id: string;
  name: string;
  sourceTab: "studio" | "merger" | "cleaner" | "transcribe" | "audio-to-srt";
  createdAt: number;
  durationSeconds: number;
  sizeBytes: number;
  dataUrl: string;
  format: string;
  presetUsed?: string;
  linkId?: string;
}

export interface StoredSrtItem {
  id: string;
  name: string;
  sourceTab: "audio-to-srt" | "srt-cleaner" | "studio";
  createdAt: number;
  cuesCount: number;
  srtContent: string;
  durationSeconds?: number;
  scriptStyle?: string;
  filename?: string;
  linkId?: string;
}

export interface StoredTextItem {
  id: string;
  name: string;
  sourceTab: "studio" | "transcribe" | "srt-cleaner" | "manual";
  createdAt: number;
  textContent: string;
  wordCount: number;
  charCount: number;
  filename?: string;
  linkId?: string;
}

const DB_NAME = "AudioStudioDB_v2";
const DB_VERSION = 3;
const AUDIO_STORE = "audio_stack";
const SRT_STORE = "srt_stack";
const TEXT_STORE = "text_stack";
export const MAX_AUDIO_LIMIT = 20;
export const MAX_SRT_LIMIT = 20;
export const MAX_TEXT_LIMIT = 20;

import { sanitizeFileBaseName, resetSequenceNumber } from "@/lib/file-naming";
import {
  deleteAudioFromStorage,
  clearAllStudioAudioTracks,
} from "@/lib/tts-audio-store";
import { clearPipelineAudioFiles } from "@/lib/pipeline-persist";

function notifyVaultUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("vault-storage-updated"));
  }
}

function notifyVaultRename(kind: "audio" | "srt" | "text", id: string, name: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("vault-item-renamed", { detail: { kind, id, name } })
    );
  }
}

function notifyVaultAudioDeleted(detail: { all: boolean; id?: string }) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("vault-audio-deleted", { detail }));
  }
}

function notifyVaultSrtDeleted(detail: { all: boolean; id?: string }) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("vault-srt-deleted", { detail }));
  }
}

function notifyVaultTextDeleted(detail: { all: boolean; id?: string }) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("vault-text-deleted", { detail }));
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not available in this environment"));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onblocked = () => {
      console.warn("IndexedDB open blocked: another connection has the database open");
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const tx = (event.target as IDBOpenDBRequest).transaction;

      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        const aStore = db.createObjectStore(AUDIO_STORE, { keyPath: "id" });
        aStore.createIndex("createdAt", "createdAt", { unique: false });
        aStore.createIndex("sourceTab", "sourceTab", { unique: false });
        aStore.createIndex("linkId", "linkId", { unique: false });
      } else if (tx) {
        try {
          const aStore = tx.objectStore(AUDIO_STORE);
          if (!aStore.indexNames.contains("createdAt")) {
            aStore.createIndex("createdAt", "createdAt", { unique: false });
          }
          if (!aStore.indexNames.contains("sourceTab")) {
            aStore.createIndex("sourceTab", "sourceTab", { unique: false });
          }
          if (!aStore.indexNames.contains("linkId")) {
            aStore.createIndex("linkId", "linkId", { unique: false });
          }
        } catch (e) {
          console.warn("Could not verify audio indexes:", e);
        }
      }

      if (!db.objectStoreNames.contains(SRT_STORE)) {
        const sStore = db.createObjectStore(SRT_STORE, { keyPath: "id" });
        sStore.createIndex("createdAt", "createdAt", { unique: false });
        sStore.createIndex("sourceTab", "sourceTab", { unique: false });
        sStore.createIndex("linkId", "linkId", { unique: false });
      } else if (tx) {
        try {
          const sStore = tx.objectStore(SRT_STORE);
          if (!sStore.indexNames.contains("createdAt")) {
            sStore.createIndex("createdAt", "createdAt", { unique: false });
          }
          if (!sStore.indexNames.contains("sourceTab")) {
            sStore.createIndex("sourceTab", "sourceTab", { unique: false });
          }
          if (!sStore.indexNames.contains("linkId")) {
            sStore.createIndex("linkId", "linkId", { unique: false });
          }
        } catch (e) {
          console.warn("Could not verify srt indexes:", e);
        }
      }

      if (!db.objectStoreNames.contains(TEXT_STORE)) {
        const tStore = db.createObjectStore(TEXT_STORE, { keyPath: "id" });
        tStore.createIndex("createdAt", "createdAt", { unique: false });
        tStore.createIndex("sourceTab", "sourceTab", { unique: false });
        tStore.createIndex("linkId", "linkId", { unique: false });
      } else if (tx) {
        try {
          const tStore = tx.objectStore(TEXT_STORE);
          if (!tStore.indexNames.contains("createdAt")) {
            tStore.createIndex("createdAt", "createdAt", { unique: false });
          }
          if (!tStore.indexNames.contains("sourceTab")) {
            tStore.createIndex("sourceTab", "sourceTab", { unique: false });
          }
          if (!tStore.indexNames.contains("linkId")) {
            tStore.createIndex("linkId", "linkId", { unique: false });
          }
        } catch (e) {
          console.warn("Could not verify text indexes:", e);
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// AUDIO QUEUE OPERATIONS (MAX 20 FIFO)
// ─────────────────────────────────────────────────────────────────────────────

export async function saveAudioToQueue(
  item: Omit<StoredAudioItem, "id" | "createdAt"> & { id?: string }
): Promise<StoredAudioItem> {
  const db = await openDB();
  const newItem: StoredAudioItem = {
    ...item,
    id: item.id || `audio_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    createdAt: Date.now(),
  };

  return await new Promise<StoredAudioItem>((resolve, reject) => {
    try {
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        reject(new Error(`Store ${AUDIO_STORE} not found in database`));
        return;
      }
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      const store = tx.objectStore(AUDIO_STORE);

      store.put(newItem);

      // FIFO pruning using key cursor — avoids loading massive dataUrls into RAM
      const countReq = store.count();
      countReq.onsuccess = () => {
        const count = countReq.result;
        if (count > MAX_AUDIO_LIMIT) {
          const excess = count - MAX_AUDIO_LIMIT;
          let deleted = 0;
          try {
            const index = store.index("createdAt");
            const cursorReq = index.openKeyCursor(); // ASC order: oldest first
            cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (cursor && deleted < excess) {
                store.delete(cursor.primaryKey);
                deleted++;
                cursor.continue();
              }
            };
          } catch {
            // fallback if index missing
          }
        }
      };

      tx.oncomplete = () => {
        notifyVaultUpdate();
        resolve(newItem);
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    } catch (err) {
      reject(err);
    }
  });
}

export async function getAudioQueue(): Promise<StoredAudioItem[]> {
  try {
    const db = await openDB();
    if (!db.objectStoreNames.contains(AUDIO_STORE)) {
      return [];
    }
    return await new Promise<StoredAudioItem[]>((resolve, reject) => {
      try {
        const tx = db.transaction(AUDIO_STORE, "readonly");
        const store = tx.objectStore(AUDIO_STORE);
        const req = store.getAll();

        req.onsuccess = () => {
          const items: StoredAudioItem[] = req.result || [];
          items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          resolve(items.slice(0, MAX_AUDIO_LIMIT));
        };
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  } catch (e) {
    console.warn("Failed to load IndexedDB audio queue:", e);
    return [];
  }
}

export async function getLatestAudioByTab(
  tab: "studio" | "merger" | "cleaner" | "transcribe" | "audio-to-srt"
): Promise<StoredAudioItem | null> {
  const all = await getAudioQueue();
  const match = all.find((item) => item.sourceTab === tab);
  return match || null;
}

export async function renameAudioInQueue(
  id: string,
  newName: string
): Promise<StoredAudioItem | null> {
  const cleanName = sanitizeFileBaseName(newName);
  const db = await openDB();
  if (!db.objectStoreNames.contains(AUDIO_STORE)) return null;
  return await new Promise<StoredAudioItem | null>((resolve, reject) => {
    try {
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      const store = tx.objectStore(AUDIO_STORE);
      const getReq = store.get(id);
      let updated: StoredAudioItem | null = null;
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredAudioItem | undefined;
        if (!existing) return;
        updated = { ...existing, name: cleanName };
        store.put(updated);
      };
      tx.oncomplete = () => {
        if (updated) {
          notifyVaultUpdate();
          notifyVaultRename("audio", id, cleanName);
        }
        resolve(updated);
      };
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function deleteAudioFromQueue(id: string): Promise<void> {
  const db = await openDB();
  if (db.objectStoreNames.contains(AUDIO_STORE)) {
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(AUDIO_STORE, "readwrite");
        const store = tx.objectStore(AUDIO_STORE);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }
  await deleteAudioFromStorage(id);
  notifyVaultUpdate();
  notifyVaultAudioDeleted({ all: false, id });
}

export async function clearAudioQueue(): Promise<void> {
  const db = await openDB();
  if (db.objectStoreNames.contains(AUDIO_STORE)) {
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(AUDIO_STORE, "readwrite");
        const store = tx.objectStore(AUDIO_STORE);
        store.clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }
  await Promise.allSettled([
    clearAllStudioAudioTracks(),
    clearPipelineAudioFiles(),
  ]);
  resetSequenceNumber("audio");
  notifyVaultUpdate();
  notifyVaultAudioDeleted({ all: true });
}

// ─────────────────────────────────────────────────────────────────────────────
// SRT QUEUE OPERATIONS (MAX 20 FIFO)
// ─────────────────────────────────────────────────────────────────────────────

export async function saveSrtToQueue(
  item: Omit<StoredSrtItem, "id" | "createdAt" | "cuesCount"> & {
    id?: string;
    cuesCount?: number;
  }
): Promise<StoredSrtItem> {
  const db = await openDB();
  const calculatedCues =
    item.cuesCount !== undefined
      ? item.cuesCount
      : (item.srtContent.match(/-->/g) || []).length;

  const newItem: StoredSrtItem = {
    ...item,
    cuesCount: calculatedCues,
    filename: item.filename || `${item.name.replace(/\s+/g, "_")}.srt`,
    id: item.id || `srt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    createdAt: Date.now(),
  };

  return await new Promise<StoredSrtItem>((resolve, reject) => {
    try {
      if (!db.objectStoreNames.contains(SRT_STORE)) {
        reject(new Error(`Store ${SRT_STORE} not found in database`));
        return;
      }
      const tx = db.transaction(SRT_STORE, "readwrite");
      const store = tx.objectStore(SRT_STORE);

      store.put(newItem);

      // FIFO pruning using key cursor
      const countReq = store.count();
      countReq.onsuccess = () => {
        const count = countReq.result;
        if (count > MAX_SRT_LIMIT) {
          const excess = count - MAX_SRT_LIMIT;
          let deleted = 0;
          try {
            const index = store.index("createdAt");
            const cursorReq = index.openKeyCursor(); // ASC order: oldest first
            cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (cursor && deleted < excess) {
                store.delete(cursor.primaryKey);
                deleted++;
                cursor.continue();
              }
            };
          } catch {
            // fallback
          }
        }
      };

      tx.oncomplete = () => {
        notifyVaultUpdate();
        resolve(newItem);
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    } catch (err) {
      reject(err);
    }
  });
}

export async function getSrtQueue(): Promise<StoredSrtItem[]> {
  try {
    const db = await openDB();
    if (!db.objectStoreNames.contains(SRT_STORE)) {
      return [];
    }
    return await new Promise<StoredSrtItem[]>((resolve, reject) => {
      try {
        const tx = db.transaction(SRT_STORE, "readonly");
        const store = tx.objectStore(SRT_STORE);
        const req = store.getAll();

        req.onsuccess = () => {
          const items: StoredSrtItem[] = req.result || [];
          items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          resolve(items.slice(0, MAX_SRT_LIMIT));
        };
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  } catch (e) {
    console.warn("Failed to load IndexedDB SRT queue:", e);
    return [];
  }
}

export async function renameSrtInQueue(
  id: string,
  newName: string
): Promise<StoredSrtItem | null> {
  const cleanName = sanitizeFileBaseName(newName);
  const db = await openDB();
  if (!db.objectStoreNames.contains(SRT_STORE)) return null;
  return await new Promise<StoredSrtItem | null>((resolve, reject) => {
    try {
      const tx = db.transaction(SRT_STORE, "readwrite");
      const store = tx.objectStore(SRT_STORE);
      const getReq = store.get(id);
      let updated: StoredSrtItem | null = null;
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredSrtItem | undefined;
        if (!existing) return;
        updated = { ...existing, name: cleanName, filename: `${cleanName}.srt` };
        store.put(updated);
      };
      tx.oncomplete = () => {
        if (updated) {
          notifyVaultUpdate();
          notifyVaultRename("srt", id, cleanName);
        }
        resolve(updated);
      };
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function deleteSrtFromQueue(id: string): Promise<void> {
  const db = await openDB();
  if (!db.objectStoreNames.contains(SRT_STORE)) return;
  return await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(SRT_STORE, "readwrite");
      const store = tx.objectStore(SRT_STORE);
      store.delete(id);
      tx.oncomplete = () => {
        notifyVaultUpdate();
        notifyVaultSrtDeleted({ all: false, id });
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function clearSrtQueue(): Promise<void> {
  const db = await openDB();
  if (!db.objectStoreNames.contains(SRT_STORE)) return;
  return await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(SRT_STORE, "readwrite");
      const store = tx.objectStore(SRT_STORE);
      store.clear();
      tx.oncomplete = () => {
        resetSequenceNumber("srt");
        notifyVaultUpdate();
        notifyVaultSrtDeleted({ all: true });
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// TEXT (VOICELINE .TXT) QUEUE OPERATIONS (MAX 20 FIFO)
// ─────────────────────────────────────────────────────────────────────────────

export async function saveTextToQueue(
  item: Omit<StoredTextItem, "id" | "createdAt" | "wordCount" | "charCount"> & {
    id?: string;
    wordCount?: number;
    charCount?: number;
  }
): Promise<StoredTextItem> {
  const db = await openDB();
  const cleanText = item.textContent || "";
  const wordCount =
    item.wordCount !== undefined
      ? item.wordCount
      : cleanText.trim()
      ? cleanText.trim().split(/\s+/).length
      : 0;
  const charCount = item.charCount !== undefined ? item.charCount : cleanText.length;

  const newItem: StoredTextItem = {
    ...item,
    textContent: cleanText,
    wordCount,
    charCount,
    filename: item.filename || `${item.name.replace(/\s+/g, "_")}.txt`,
    id: item.id || `txt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    createdAt: Date.now(),
  };

  return await new Promise<StoredTextItem>((resolve, reject) => {
    try {
      if (!db.objectStoreNames.contains(TEXT_STORE)) {
        reject(new Error(`Store ${TEXT_STORE} not found in database`));
        return;
      }
      const tx = db.transaction(TEXT_STORE, "readwrite");
      const store = tx.objectStore(TEXT_STORE);

      store.put(newItem);

      const countReq = store.count();
      countReq.onsuccess = () => {
        const count = countReq.result;
        if (count > MAX_TEXT_LIMIT) {
          const excess = count - MAX_TEXT_LIMIT;
          let deleted = 0;
          try {
            const index = store.index("createdAt");
            const cursorReq = index.openKeyCursor();
            cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (cursor && deleted < excess) {
                store.delete(cursor.primaryKey);
                deleted++;
                cursor.continue();
              }
            };
          } catch {
            // fallback
          }
        }
      };

      tx.oncomplete = () => {
        notifyVaultUpdate();
        resolve(newItem);
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    } catch (err) {
      reject(err);
    }
  });
}

export async function getTextQueue(): Promise<StoredTextItem[]> {
  try {
    const db = await openDB();
    if (!db.objectStoreNames.contains(TEXT_STORE)) {
      return [];
    }
    return await new Promise<StoredTextItem[]>((resolve, reject) => {
      try {
        const tx = db.transaction(TEXT_STORE, "readonly");
        const store = tx.objectStore(TEXT_STORE);
        const req = store.getAll();

        req.onsuccess = () => {
          const items: StoredTextItem[] = req.result || [];
          items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          resolve(items.slice(0, MAX_TEXT_LIMIT));
        };
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  } catch (e) {
    console.warn("Failed to load IndexedDB text queue:", e);
    return [];
  }
}

export async function renameTextInQueue(
  id: string,
  newName: string
): Promise<StoredTextItem | null> {
  const cleanName = sanitizeFileBaseName(newName);
  const db = await openDB();
  if (!db.objectStoreNames.contains(TEXT_STORE)) return null;
  return await new Promise<StoredTextItem | null>((resolve, reject) => {
    try {
      const tx = db.transaction(TEXT_STORE, "readwrite");
      const store = tx.objectStore(TEXT_STORE);
      const getReq = store.get(id);
      let updated: StoredTextItem | null = null;
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredTextItem | undefined;
        if (!existing) return;
        updated = { ...existing, name: cleanName, filename: `${cleanName}.txt` };
        store.put(updated);
      };
      tx.oncomplete = () => {
        if (updated) {
          notifyVaultUpdate();
          notifyVaultRename("text", id, cleanName);
        }
        resolve(updated);
      };
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function deleteTextFromQueue(id: string): Promise<void> {
  const db = await openDB();
  if (!db.objectStoreNames.contains(TEXT_STORE)) return;
  return await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(TEXT_STORE, "readwrite");
      const store = tx.objectStore(TEXT_STORE);
      store.delete(id);
      tx.oncomplete = () => {
        notifyVaultUpdate();
        notifyVaultTextDeleted({ all: false, id });
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function clearTextQueue(): Promise<void> {
  const db = await openDB();
  if (!db.objectStoreNames.contains(TEXT_STORE)) return;
  return await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(TEXT_STORE, "readwrite");
      const store = tx.objectStore(TEXT_STORE);
      store.clear();
      tx.oncomplete = () => {
        resetSequenceNumber("text");
        notifyVaultUpdate();
        notifyVaultTextDeleted({ all: true });
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}
