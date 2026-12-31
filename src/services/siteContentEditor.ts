import { ApiClientError, requestJson } from "@/services/apiClient";
import { useAdminOfflineStore } from "@/stores/adminOffline";
import { useAuthStore } from "@/stores/auth";
import { usePrivateContentStore } from "@/stores/privateContent";
import { useSiteContentStore } from "@/stores/siteContent";
import type {
  AdminContentSnapshot,
  PrivateContentSections,
  SiteContentSections,
} from "@/typings/siteContent";

interface SectionUpdate<Content> {
  section: string;
  content: Content;
  revision: number;
  updatedAt: string;
}

export const saveSiteContentSection = async <Section extends keyof SiteContentSections>(
  section: Section,
  content: SiteContentSections[Section],
) => {
  const snapshot = useSiteContentStore.getState().snapshot;
  try {
    const outcome = await useAdminOfflineStore.getState().saveSection(
      section,
      snapshot.sectionRevisions[section],
      snapshot.sections[section],
      content,
    );
    if (outcome.status === "queued") {
      useSiteContentStore.getState().replaceSection(
        section,
        content,
        snapshot.sectionRevisions[section],
        new Date().toISOString(),
      );
      return content;
    }
    const result = outcome.result as SectionUpdate<SiteContentSections[Section]>;
    useSiteContentStore.getState().replaceSection(
      section,
      result.content,
      result.revision,
      result.updatedAt,
    );
    void useSiteContentStore.getState().refresh(true);
    return result.content;
  } catch (reason) {
    if (reason instanceof ApiClientError && reason.status === 401) {
      useAuthStore.getState().expireSession();
    }
    if (reason instanceof ApiClientError && reason.status === 409) {
      try {
        const latest = await requestJson<AdminContentSnapshot>("/api/admin/content");
        useSiteContentStore.getState().replaceSnapshot(latest);
        usePrivateContentStore.getState().applyAdminSnapshot(latest);
      } catch {
        await useSiteContentStore.getState().refresh(true);
      }
    }
    throw reason;
  }
};

export const savePrivateContentSection = async <Section extends keyof PrivateContentSections>(
  section: Section,
  content: PrivateContentSections[Section],
) => {
  const privateStore = usePrivateContentStore.getState();
  const baseRevision = privateStore.revisions[section];
  const baseContent = privateStore.sections[section];
  try {
    const outcome = await useAdminOfflineStore.getState().saveSection(
      section,
      baseRevision,
      baseContent,
      content,
    );
    if (outcome.status === "queued") {
      usePrivateContentStore.getState().replaceSection(section, content, baseRevision);
      return content;
    }
    const result = outcome.result as SectionUpdate<PrivateContentSections[Section]>;
    usePrivateContentStore.getState().replaceSection(section, result.content, result.revision);
    return result.content;
  } catch (reason) {
    if (reason instanceof ApiClientError && reason.status === 401) {
      useAuthStore.getState().expireSession();
    }
    if (reason instanceof ApiClientError && reason.status === 409) {
      await usePrivateContentStore.getState().loadFromServer();
    }
    throw reason;
  }
};
