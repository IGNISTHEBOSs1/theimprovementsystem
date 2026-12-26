import { useEffect, useState } from "react";

/**
 * Stores an independent copy of the user's chosen profile photo inside the
 * app's private on-device IndexedDB storage so deleting the original image
 * from the phone Gallery/Files app never breaks or removes the profile photo.
 * Photos never leave the device and are never uploaded to Kinetic servers.
 */

const DB_NAME = "kinetic_local_media";
const STORE_NAME = "avatars";
const DB_VERSION = 1;
const PHOTO_UPDATED_EVENT = "kinetic:profile-photo-updated";

function storageKey(userId?: string | null): string {
  return userId && userId.trim().length > 0 ? userId.trim() : "local";
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Local photo storage is unavailable on this device."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open local photo storage."));
  });
}

function notifyPhotoUpdated(key: string): void {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent(PHOTO_UPDATED_EVENT, { detail: { key } }));
  }
}

export async function saveLocalProfilePhoto(
  userId: string | null | undefined,
  blob: Blob,
): Promise<void> {
  const key = storageKey(userId);
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("Could not save your photo on this device."));
      tx.onabort = () =>
        reject(tx.error ?? new Error("Saving your photo was cancelled."));
    });
  } finally {
    db.close();
  }
  notifyPhotoUpdated(key);
}

export async function loadLocalProfilePhotoBlob(
  userId: string | null | undefined,
): Promise<Blob | null> {
  if (typeof indexedDB === "undefined") return null;
  const key = storageKey(userId);
  let db: IDBDatabase | null = null;
  try {
    db = await openMediaDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const result = req.result;
        resolve(result instanceof Blob ? result : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function removeLocalProfilePhoto(
  userId: string | null | undefined,
): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const key = storageKey(userId);
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("Could not remove your photo."));
    });
  } finally {
    db.close();
  }
  notifyPhotoUpdated(key);
}

export function useLocalProfilePhoto(userId?: string | null): string | undefined {
  const [url, setUrl] = useState<string | undefined>(undefined);
  const key = storageKey(userId);

  useEffect(() => {
    let active = true;
    let currentObjectUrl: string | undefined;

    const refresh = async () => {
      const blob = await loadLocalProfilePhotoBlob(userId);
      if (!active) return;
      if (currentObjectUrl) {
        URL.revokeObjectURL(currentObjectUrl);
        currentObjectUrl = undefined;
      }
      if (blob) {
        currentObjectUrl = URL.createObjectURL(blob);
        setUrl(currentObjectUrl);
      } else {
        setUrl(undefined);
      }
    };

    void refresh();

    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (!detail?.key || detail.key === key) {
        void refresh();
      }
    };
    window.addEventListener(PHOTO_UPDATED_EVENT, onUpdated);

    return () => {
      active = false;
      window.removeEventListener(PHOTO_UPDATED_EVENT, onUpdated);
      if (currentObjectUrl) {
        URL.revokeObjectURL(currentObjectUrl);
      }
    };
  }, [userId, key]);

  return url;
}
