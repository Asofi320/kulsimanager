import type { AppSettings, Article } from '../types';

const DB_NAME = 'article_preview_link_manager_v1';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const LS_FALLBACK_KEY = 'aplm_workspace_state_v1';

export interface PersistedWorkspace {
  articles: Article[];
  activeArticleId: string;
  settings: AppSettings;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function loadWorkspace(): Promise<PersistedWorkspace | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get('state');
      req.onsuccess = () => resolve((req.result as PersistedWorkspace) || null);
      req.onerror = () => reject(req.error || new Error('Failed to read IndexedDB'));
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as PersistedWorkspace) : null;
    } catch {
      return null;
    }
  }
}

export async function saveWorkspace(state: PersistedWorkspace): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, 'state');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error('Failed to write IndexedDB'));
    });
  } catch {
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
    } catch {
      // Storage quota full or blocked
    }
  }
}
