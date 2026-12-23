export interface OfflineInvoiceDraft {
  offlineClientId: string;
  createdAt: string;
  customerId: number;
  customerName: string;
  branchId: number;
  calcMethod: string;
  pricingMode?: 'exclusive' | 'inclusive';
  isInterstate?: boolean;
  items: Array<{
    ornamentId: number;
    ornamentCode: string;
    ornamentName: string;
    lockedRate: number;
    makingCharge: number;
    wastageCharge: number;
    stoneValue: number;
    hallmarkCharge: number;
    otherCharges: number;
  }>;
  payments: Array<{ mode: string; amount: number; referenceNo?: string }>;
  discountAmount: number;
  totalEstimated: number;
}

const DB_NAME = 'jewelflow_offline_db';
const DB_VERSION = 2;
const STORE_NAME = 'invoice_queue';

function openDBAtVersion(version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const req = version !== undefined ? indexedDB.open(DB_NAME, version) : indexedDB.open(DB_NAME);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'offlineClientId' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Offline invoice storage upgrade was blocked by another open tab.'));
  });
}

async function openDB(): Promise<IDBDatabase> {
  let db: IDBDatabase;
  try {
    db = await openDBAtVersion(DB_VERSION);
  } catch (err: any) {
    if (err?.name === 'VersionError') {
      db = await openDBAtVersion();
    } else {
      throw err;
    }
  }
  if (!db.objectStoreNames.contains(STORE_NAME)) {
    const nextVersion = db.version + 1;
    db.close();
    db = await openDBAtVersion(nextVersion);
  }
  return db;
}

export async function saveOfflineInvoiceDraft(draft: OfflineInvoiceDraft): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(draft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Failed to save offline invoice draft.'));
    });
  } finally {
    db.close();
  }
}

export async function listOfflineInvoiceDrafts(): Promise<OfflineInvoiceDraft[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDB();
    if (!db.objectStoreNames.contains(STORE_NAME)) return [];
    return await new Promise<OfflineInvoiceDraft[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result || []) as OfflineInvoiceDraft[]);
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Failed to read offline invoice drafts.'));
    });
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

export async function removeOfflineInvoiceDraft(offlineClientId: string): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(offlineClientId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Failed to remove offline invoice draft.'));
    });
  } finally {
    db.close();
  }
}
