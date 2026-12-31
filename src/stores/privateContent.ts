import { create } from "zustand";
import { requestJson } from "@/services/apiClient";
import {
  clearCachedPrivateState,
  readCachedPrivateState,
  writeCachedPrivateState,
} from "@/services/offlineDatabase";
import type {
  AdminContentSnapshot,
  OwnerNotesConfig,
  PrivateContentSections,
  SiteLinkConfig,
} from "@/typings/siteContent";

const emptyNotes = (): OwnerNotesConfig => ({ text: "", todos: [] });
const emptySections = (): PrivateContentSections => ({
  privateLinks: [],
  ownerNotes: emptyNotes(),
});

interface PrivateContentStore {
  sections: PrivateContentSections;
  revisions: Record<keyof PrivateContentSections, number>;
  loaded: boolean;
  loading: boolean;
  loadFromServer: () => Promise<void>;
  loadFromCache: () => Promise<void>;
  applyAdminSnapshot: (snapshot: AdminContentSnapshot) => void;
  replaceSection: <Section extends keyof PrivateContentSections>(
    section: Section,
    content: PrivateContentSections[Section],
    revision: number,
  ) => void;
  clear: () => void;
}

export const usePrivateContentStore = create<PrivateContentStore>((set, get) => ({
  sections: emptySections(),
  revisions: { privateLinks: 0, ownerNotes: 0 },
  loaded: false,
  loading: false,
  loadFromServer: async () => {
    if (get().loading) return;
    set({ loading: true });
    try {
      const result = await requestJson<AdminContentSnapshot>("/api/admin/content");
      get().applyAdminSnapshot(result);
    } catch {
      await get().loadFromCache();
    } finally {
      set({ loading: false });
    }
  },
  loadFromCache: async () => {
    const cached = await readCachedPrivateState();
    if (cached) {
      set({
        sections: {
          privateLinks: Array.isArray(cached.sections.privateLinks) ? cached.sections.privateLinks : [],
          ownerNotes: cached.sections.ownerNotes ?? emptyNotes(),
        },
        revisions: {
          privateLinks: cached.revisions.privateLinks ?? 0,
          ownerNotes: cached.revisions.ownerNotes ?? 0,
        },
        loaded: true,
      });
    } else {
      set({ loaded: true });
    }
  },
  applyAdminSnapshot: (snapshot) => {
    const sections: PrivateContentSections = {
      privateLinks: Array.isArray(snapshot.sections.privateLinks) ? structuredClone(snapshot.sections.privateLinks) : [],
      ownerNotes: snapshot.sections.ownerNotes ? structuredClone(snapshot.sections.ownerNotes) : emptyNotes(),
    };
    const revisions: Record<keyof PrivateContentSections, number> = {
      privateLinks: snapshot.sectionRevisions.privateLinks ?? 0,
      ownerNotes: snapshot.sectionRevisions.ownerNotes ?? 0,
    };
    set({ sections, revisions, loaded: true });
    void writeCachedPrivateState(sections, revisions);
  },
  replaceSection: (section, content, revision) => {
    const nextSections = {
      ...get().sections,
      [section]: structuredClone(content),
    } as PrivateContentSections;
    const nextRevisions = {
      ...get().revisions,
      [section]: revision,
    };
    set({ sections: nextSections, revisions: nextRevisions, loaded: true });
    void writeCachedPrivateState(nextSections, nextRevisions);
  },
  clear: () => {
    set({
      sections: emptySections(),
      revisions: { privateLinks: 0, ownerNotes: 0 },
      loaded: false,
      loading: false,
    });
    void clearCachedPrivateState();
  },
}));

export type { SiteLinkConfig, OwnerNotesConfig };
