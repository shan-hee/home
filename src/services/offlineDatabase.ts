import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { nullable, number, object, picklist, safeParse, string, unknown } from "valibot";
import type { AllContentSections, PrivateContentSections } from "@/typings/siteContent";

export type ContentSection = keyof AllContentSections;

export interface AdminDraft {
  section: ContentSection;
  baseRevision: number;
  baseContent: unknown;
  editedContent: unknown;
  updatedAt: string;
}

export interface AdminMutation {
  mutationId: string;
  section: ContentSection;
  baseRevision: number;
  baseContent: unknown;
  content: unknown;
  createdAt: string;
  status: "pending" | "conflict";
  attempts: number;
  lastError: string | null;
}

export interface RememberedOwner {
  key: "owner";
  deviceId: string;
  deviceName: string;
  expiresAt: string;
}

export interface CachedPrivateState {
  key: "private-cache";
  sections: PrivateContentSections;
  revisions: Record<keyof PrivateContentSections, number>;
  updatedAt: string;
}

type MetadataRecord = RememberedOwner | CachedPrivateState;

interface OfflineDatabase extends DBSchema {
  adminDrafts: {
    key: ContentSection;
    value: AdminDraft;
  };
  adminOutbox: {
    key: string;
    value: AdminMutation;
    indexes: { "by-section": ContentSection; "by-status": AdminMutation["status"] };
  };
  metadata: {
    key: string;
    value: MetadataRecord;
  };
}

const sectionValues = [
  "profile",
  "siteLinks",
  "socialLinks",
  "music",
  "wallpaper",
  "preferences",
  "hitokoto",
  "countdowns",
  "privateLinks",
  "ownerNotes",
] as const;

const draftSchema = object({
  section: picklist(sectionValues),
  baseRevision: number(),
  baseContent: unknown(),
  editedContent: unknown(),
  updatedAt: string(),
});
const mutationSchema = object({
  mutationId: string(),
  section: picklist(sectionValues),
  baseRevision: number(),
  baseContent: unknown(),
  content: unknown(),
  createdAt: string(),
  status: picklist(["pending", "conflict"]),
  attempts: number(),
  lastError: nullable(string()),
});
const rememberedOwnerSchema = object({
  key: picklist(["owner"]),
  deviceId: string(),
  deviceName: string(),
  expiresAt: string(),
});

let databasePromise: Promise<IDBPDatabase<OfflineDatabase>> | null = null;

const getDatabase = async (): Promise<IDBPDatabase<OfflineDatabase> | null> => {
  if (typeof indexedDB === "undefined") return null;
  if (!databasePromise) {
    databasePromise = openDB<OfflineDatabase>("home-admin-offline", 2, {
      async upgrade(db, oldVersion, _newVersion, transaction) {
        if (oldVersion < 1) {
          db.createObjectStore("adminDrafts", { keyPath: "section" });
          const outbox = db.createObjectStore("adminOutbox", { keyPath: "mutationId" });
          outbox.createIndex("by-section", "section");
          outbox.createIndex("by-status", "status");
          db.createObjectStore("metadata", { keyPath: "key" });
        }
        if (oldVersion < 2) {
          const changedSections: ContentSection[] = ["wallpaper", "preferences"];
          const drafts = transaction.objectStore("adminDrafts");
          const outbox = transaction.objectStore("adminOutbox");
          await Promise.all(changedSections.map(async (section) => {
            await drafts.delete(section);
            const records = await outbox.index("by-section").getAll(section);
            await Promise.all(records.map((record) => outbox.delete(record.mutationId)));
          }));
        }
      },
    });
  }
  try {
    return await databasePromise;
  } catch {
    databasePromise = null;
    return null;
  }
};

export const readAdminDraft = async (section: ContentSection) => {
  const db = await getDatabase();
  if (!db) return null;
  const parsed = safeParse(draftSchema, await db.get("adminDrafts", section));
  return parsed.success ? parsed.output as AdminDraft : null;
};

export const writeAdminDraft = async (draft: AdminDraft) => {
  const db = await getDatabase();
  if (!db) return;
  await db.put("adminDrafts", draft);
};

export const deleteAdminDraft = async (section: ContentSection) => {
  const db = await getDatabase();
  if (!db) return;
  await db.delete("adminDrafts", section);
};

export const deleteAdminSectionState = async (section: ContentSection) => {
  const db = await getDatabase();
  if (!db) return;
  const transaction = db.transaction(["adminDrafts", "adminOutbox"], "readwrite");
  await transaction.objectStore("adminDrafts").delete(section);
  const records = await transaction.objectStore("adminOutbox").index("by-section").getAll(section);
  await Promise.all(records.map((record) => transaction.objectStore("adminOutbox").delete(record.mutationId)));
  await transaction.done;
};

export const putAdminMutation = async (mutation: AdminMutation) => {
  const db = await getDatabase();
  if (!db) return;
  const transaction = db.transaction("adminOutbox", "readwrite");
  const existing = await transaction.store.index("by-section").getAll(mutation.section);
  await Promise.all(existing.map((item) => transaction.store.delete(item.mutationId)));
  await transaction.store.put(mutation);
  await transaction.done;
};

export const updateAdminMutation = async (mutation: AdminMutation) => {
  const db = await getDatabase();
  if (!db) return;
  await db.put("adminOutbox", mutation);
};

export const deleteAdminMutation = async (mutationId: string) => {
  const db = await getDatabase();
  if (!db) return;
  await db.delete("adminOutbox", mutationId);
};

export const listAdminMutations = async () => {
  const db = await getDatabase();
  if (!db) return [];
  const records = await db.getAll("adminOutbox");
  return records.flatMap((record) => {
    const parsed = safeParse(mutationSchema, record);
    return parsed.success ? [parsed.output as AdminMutation] : [];
  }).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
};

export const rememberOwner = async (owner: Omit<RememberedOwner, "key">) => {
  try {
    const db = await getDatabase();
    if (db) await db.put("metadata", { key: "owner", ...owner });
  } catch { /* 在线会话本身仍然有效。 */ }
};

export const readRememberedOwner = async () => {
  try {
    const db = await getDatabase();
    if (!db) return null;
    const parsed = safeParse(rememberedOwnerSchema, await db.get("metadata", "owner"));
    if (!parsed.success || Date.parse(parsed.output.expiresAt) <= Date.now()) return null;
    return parsed.output as RememberedOwner;
  } catch { return null; }
};

export const forgetOwner = async () => {
  try {
    const db = await getDatabase();
    if (db) {
      await Promise.all([
        db.delete("metadata", "owner"),
        db.delete("metadata", "private-cache"),
      ]);
    }
  } catch { /* 无可用的本地数据库时无需处理。 */ }
};

export const readCachedPrivateState = async (): Promise<CachedPrivateState | null> => {
  try {
    const db = await getDatabase();
    if (!db) return null;
    const value = await db.get("metadata", "private-cache");
    if (!value || value.key !== "private-cache") return null;
    return value;
  } catch { return null; }
};

export const writeCachedPrivateState = async (
  sections: PrivateContentSections,
  revisions: Record<keyof PrivateContentSections, number>,
) => {
  try {
    const db = await getDatabase();
    if (!db) return;
    await db.put("metadata", {
      key: "private-cache",
      sections: structuredClone(sections),
      revisions: { ...revisions },
      updatedAt: new Date().toISOString(),
    });
  } catch { /* 离线私密缓存失败不影响在线读写。 */ }
};

export const clearCachedPrivateState = async () => {
  try {
    const db = await getDatabase();
    if (db) await db.delete("metadata", "private-cache");
  } catch { /* 忽略清理异常。 */ }
};
