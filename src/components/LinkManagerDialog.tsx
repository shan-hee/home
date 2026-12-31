import { FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import DynamicIcon, { ICON_CODE_PATTERN } from "@/components/DynamicIcon";
import {
  AnimateIcon,
  CheckIcon,
  DownloadIcon,
  LockIcon,
  PlusIcon,
  TrashIcon,
  UnlockIcon,
  XIcon,
} from "@/components/icons";
import { OVERLAY_TRANSITION, POPOVER_TRANSITION } from "@/components/motion/presets";
import SiteLinkIcon from "@/components/SiteLinkIcon";
import { requestJson } from "@/services/apiClient";
import type { SiteLinkConfig, SocialLinkConfig } from "@/typings/siteContent";
import { toast } from "@/ui/toast";
import "@/components/LinkManagerDialog.scss";

const SITE_ICON_PRESETS = [
  "ri:blogger-fill",
  "ri:cloud-fill",
  "ri:compass-fill",
  "ri:book-fill",
  "ri:fire-fill",
  "ri:code-box-fill",
  "ri:home-5-fill",
  "ri:links-fill",
];

const SOCIAL_ICON_PRESETS = [
  "ri:github-fill",
  "ri:bilibili-fill",
  "ri:qq-fill",
  "ri:mail-fill",
  "ri:twitter-x-fill",
  "ri:telegram-fill",
  "ri:wechat-fill",
  "ri:weibo-fill",
];

const COLOR_PRESETS = ["#FF4757", "#F09A37", "#2ED573", "#25A7F0", "#5352ED", "#A55EEA", "#525866"];

export type LinkScope = "public" | "private";

interface FaviconCandidate {
  id: string;
  label: string;
  url: string;
}

interface SiteIconImportResponse {
  asset: {
    id: string;
  };
}

const safeUrl = (value: string, protocols: string[]) => {
  try {
    return protocols.includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const faviconCandidates = (value: string): FaviconCandidate[] | null => {
  try {
    const target = new URL(value.trim());
    if (target.protocol !== "http:" && target.protocol !== "https:") return null;
    const candidates: FaviconCandidate[] = [];
    if (target.protocol === "https:") {
      candidates.push(
        { id: "favicon", label: "站点图标", url: new URL("/favicon.ico", target.origin).toString() },
        { id: "apple", label: "Touch Icon", url: new URL("/apple-touch-icon.png", target.origin).toString() },
      );
    }
    candidates.push(
      { id: "google", label: "Google", url: `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(target.origin)}&sz=128` },
      { id: "duckduckgo", label: "DuckDuckGo", url: `https://icons.duckduckgo.com/ip3/${encodeURIComponent(target.hostname)}.ico` },
    );
    return candidates.filter((candidate, index) => candidates.findIndex((item) => item.url === candidate.url) === index);
  } catch {
    return null;
  }
};

interface BaseProps {
  open: boolean;
  saving: boolean;
  onClose: () => void;
  onDelete?: () => void;
}

interface SiteProps extends BaseProps {
  kind: "site";
  initial: SiteLinkConfig | null;
  isEditing?: boolean;
  categories?: string[];
  initialScope?: LinkScope;
  allowScopeSwitch?: boolean;
  autoFetchFavicon?: boolean;
  onSave: (value: SiteLinkConfig, scope?: LinkScope) => Promise<boolean> | boolean | void;
}

interface SocialProps extends BaseProps {
  kind: "social";
  initial: SocialLinkConfig | null;
  onSave: (value: SocialLinkConfig) => Promise<boolean> | boolean | void;
}

type Props = SiteProps | SocialProps;
type BodyProps = Omit<SiteProps, "open"> | Omit<SocialProps, "open">;

const defaultSite: SiteLinkConfig = {
  name: "",
  link: "https://",
  iconMode: "icon",
  iconValue: "ri:links-fill",
  iconColor: "#25A7F0",
};

const defaultSocial: SocialLinkConfig = {
  name: "",
  icon: "ri:links-fill",
  url: "https://",
};

function LinkManagerDialogBody(props: BodyProps) {
  const { saving, onClose, onDelete } = props;
  const [siteDraft, setSiteDraft] = useState<SiteLinkConfig>(() => structuredClone(props.kind === "site" ? (props.initial || defaultSite) : defaultSite));
  const [socialDraft, setSocialDraft] = useState<SocialLinkConfig>(() => structuredClone(props.kind === "social" ? (props.initial || defaultSocial) : defaultSocial));
  const [scope, setScope] = useState<LinkScope>(() => (props.kind === "site" ? (props.initialScope || "public") : "public"));
  const [faviconOptions, setFaviconOptions] = useState<FaviconCandidate[]>(() => {
    if (props.kind === "site" && props.autoFetchFavicon && props.initial?.link) {
      return faviconCandidates(props.initial.link) ?? [];
    }
    return [];
  });
  const [loadedFavicons, setLoadedFavicons] = useState<string[]>([]);
  const [failedFavicons, setFailedFavicons] = useState<string[]>([]);
  const [faviconRequest, setFaviconRequest] = useState(0);
  const [selectedFavicon, setSelectedFavicon] = useState<FaviconCandidate | null>(null);
  const [importingFavicon, setImportingFavicon] = useState(false);
  const importedAssetIds = useRef(new Set<string>());

  useEffect(() => {
    const assetIds = importedAssetIds.current;
    return () => {
      if (assetIds.size === 0) return;
      const ids = [...assetIds];
      assetIds.clear();
      ids.forEach((id) => {
        void requestJson(`/api/admin/assets/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => undefined);
      });
    };
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving && !importingFavicon) onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [importingFavicon, saving, onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (props.kind === "site") {
      const category = (siteDraft.category || "").trim();
      const draft: SiteLinkConfig = {
        name: siteDraft.name.trim(),
        link: siteDraft.link.trim(),
        iconMode: siteDraft.iconMode,
        iconValue: siteDraft.iconValue.trim(),
        iconColor: siteDraft.iconColor,
        ...(category ? { category } : {}),
      };
      if (!draft.name) return toast.error("请填写网站名称");
      if (!safeUrl(draft.link, ["http:", "https:"])) return toast.error("请填写有效的网站地址");
      if (category.length > 20) return toast.error("分类标签不能超过 20 个字符");
      if (selectedFavicon) {
        setImportingFavicon(true);
        try {
          const result = await requestJson<SiteIconImportResponse>("/api/admin/site-icons/fetch", {
            method: "POST",
            body: JSON.stringify({ siteUrl: draft.link, iconUrl: selectedFavicon.url }),
          });
          importedAssetIds.current.add(result.asset.id);
          const assetDraft: SiteLinkConfig = {
            ...draft,
            iconMode: "asset",
            iconValue: result.asset.id,
          };
          setSiteDraft(assetDraft);
          setSelectedFavicon(null);
          const saved = await props.onSave(assetDraft, scope);
          if (saved !== false) {
            importedAssetIds.current.delete(result.asset.id);
          }
        } catch (reason) {
          toast.error(reason instanceof Error ? reason.message : "网站图标存储失败");
        } finally {
          setImportingFavicon(false);
        }
        return;
      }
      if (draft.iconMode === "text") {
        draft.iconValue = siteDraft.iconValue.trim();
        if (!draft.iconValue || [...draft.iconValue].length > 4) return toast.error("图标文字需要填写 1 至 4 个字符");
      } else if (draft.iconMode === "icon") {
        draft.iconValue = draft.iconValue.toLowerCase();
        if (!ICON_CODE_PATTERN.test(draft.iconValue)) return toast.error("图标代码格式应类似 ri:blogger-fill");
      } else if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(draft.iconValue)) {
        return toast.error("请选择并存储有效的网站图标");
      }
      const saved = await props.onSave(draft, scope);
      if (saved !== false && draft.iconMode === "asset") {
        importedAssetIds.current.delete(draft.iconValue);
      }
      return;
    }
    const draft = {
      ...socialDraft,
      name: socialDraft.name.trim(),
      icon: socialDraft.icon.trim().toLowerCase(),
      url: socialDraft.url.trim(),
    };
    if (!draft.name) return toast.error("请填写社交方式名称");
    if (!safeUrl(draft.url, ["https:", "mailto:"])) return toast.error("请填写 HTTPS 或 mailto 地址");
    if (!ICON_CODE_PATTERN.test(draft.icon)) return toast.error("图标代码格式应类似 ri:github-fill");
    await props.onSave(draft);
  };

  const loadFavicons = () => {
    const candidates = faviconCandidates(siteDraft.link);
    if (!candidates) return toast.error("请先填写有效的网站地址");
    setFaviconOptions(candidates);
    setLoadedFavicons([]);
    setFailedFavicons([]);
    setSelectedFavicon(null);
    setFaviconRequest((current) => current + 1);
  };

  const settleFavicon = (url: string, loaded: boolean) => {
    if (loaded) setLoadedFavicons((current) => current.includes(url) ? current : [...current, url]);
    else setFailedFavicons((current) => current.includes(url) ? current : [...current, url]);
  };

  const selectFavicon = (candidate: FaviconCandidate) => {
    if (!loadedFavicons.includes(candidate.url)) return;
    setSelectedFavicon(candidate);
  };

  const visibleFavicons = faviconOptions.filter((candidate) => !failedFavicons.includes(candidate.url));
  const faviconsSettled = faviconOptions.length > 0
    && faviconOptions.every((candidate) => loadedFavicons.includes(candidate.url) || failedFavicons.includes(candidate.url));
  const usesR2Icon = Boolean(selectedFavicon) || siteDraft.iconMode === "asset";
  const isEditing = props.kind === "site" ? (props.isEditing ?? Boolean(props.initial)) : Boolean(props.initial);

  return createPortal(
    <motion.div
      className="link-manager-layer"
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={OVERLAY_TRANSITION}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving && !importingFavicon) onClose();
      }}
    >
      <motion.section
        className="link-manager cards"
        role="dialog"
        aria-modal="true"
        aria-labelledby="link-manager-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={POPOVER_TRANSITION}
      >
        <header>
          <div><span className="manager-mark"><PlusIcon size={17} /></span><h2 id="link-manager-title">{isEditing ? "编辑" : "添加"}{props.kind === "site" ? "网站" : "社交方式"}</h2></div>
          <AnimateIcon asChild>
            <button type="button" aria-label="关闭" disabled={saving || Boolean(importingFavicon)} onClick={onClose}><XIcon size={20} /></button>
          </AnimateIcon>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          <div className="dialog-body">
            {props.kind === "site" ? <>
              <div className="manager-preview">
                <span className="preview-icon cards" style={{ color: siteDraft.iconColor }}>
                  {selectedFavicon
                    ? <img className="site-icon-image" src={selectedFavicon.url} alt="" width="28" height="28" referrerPolicy="no-referrer" draggable={false} />
                    : <SiteLinkIcon link={siteDraft} />}
                </span>
                <div className="preview-meta">
                  <strong>{siteDraft.name || "网站名称"}</strong>
                  <small>{siteDraft.link.replace(/^https?:\/\//i, "") || "example.com"}</small>
                </div>
              </div>
              <label>网址<div className="url-fetch-control"><input type="url" value={siteDraft.link} placeholder="https://example.com" autoFocus onChange={(event) => { const link = event.target.value; setSiteDraft((current) => current.iconMode === "asset" ? { ...current, link, iconMode: "icon", iconValue: "ri:links-fill" } : { ...current, link }); setSelectedFavicon(null); setFaviconOptions([]); setLoadedFavicons([]); setFailedFavicons([]); }} /><AnimateIcon asChild><button type="button" disabled={importingFavicon} onClick={loadFavicons}><DownloadIcon size={15} />获取图标</button></AnimateIcon></div></label>
              {faviconOptions.length > 0 && <fieldset className="favicon-results"><legend>选择图标</legend>
                <div className="favicon-candidates" aria-live="polite">
                  {visibleFavicons.map((candidate) => {
                    const loaded = loadedFavicons.includes(candidate.url);
                    const selected = selectedFavicon?.url === candidate.url;
                    return <button key={`${faviconRequest}-${candidate.id}`} type="button" className={selected ? "active" : ""} disabled={!loaded || importingFavicon} aria-label={`选择${candidate.label}`} aria-pressed={selected} onClick={() => selectFavicon(candidate)}>
                      <img src={candidate.url} alt="" width="30" height="30" referrerPolicy="no-referrer" onLoad={() => settleFavicon(candidate.url, true)} onError={() => settleFavicon(candidate.url, false)} />
                      <span>{candidate.label}</span>
                      {selected && <CheckIcon className="candidate-check" size={14} drawOnMount />}
                    </button>;
                  })}
                </div>
                {faviconsSettled && visibleFavicons.length === 0 && <p className="favicon-empty" role="status">未获取到可用图标</p>}
              </fieldset>}
              <div className="field-row">
                <label>名称<input value={siteDraft.name} maxLength={80} placeholder="网站名称" onChange={(event) => setSiteDraft({ ...siteDraft, name: event.target.value })} /></label>
                <label>
                  分类标签（可选）
                  <input
                    value={siteDraft.category || ""}
                    maxLength={20}
                    placeholder={scope === "private" ? "内网、云盘…" : "工具、开发…"}
                    onChange={(event) => setSiteDraft({ ...siteDraft, category: event.target.value })}
                  />
                </label>
              </div>
              {props.categories && props.categories.length > 0 && scope === "public" && (
                <div className="category-suggestions">
                  {props.categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={(siteDraft.category || "").trim() === cat ? "active" : undefined}
                      onClick={() => setSiteDraft({ ...siteDraft, category: (siteDraft.category || "").trim() === cat ? "" : cat })}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
              {props.allowScopeSwitch && (
                <fieldset>
                  <legend>可见范围</legend>
                  <div className="segmented segmented-two">
                    <AnimateIcon asChild>
                      <button type="button" className={scope === "public" ? "active" : ""} onClick={() => setScope("public")}>
                        <UnlockIcon size={14} />公开导航
                      </button>
                    </AnimateIcon>
                    <AnimateIcon asChild>
                      <button type="button" className={scope === "private" ? "active" : ""} onClick={() => setScope("private")}>
                        <LockIcon size={14} />私密导航（仅站长）
                      </button>
                    </AnimateIcon>
                  </div>
                </fieldset>
              )}
              <fieldset><legend>图标类型</legend><div className="segmented">
                <button type="button" className={!selectedFavicon && siteDraft.iconMode === "icon" ? "active" : ""} onClick={() => { setSelectedFavicon(null); setSiteDraft({ ...siteDraft, iconMode: "icon", iconValue: "ri:links-fill" }); }}>图标库</button>
                <button type="button" className={!selectedFavicon && siteDraft.iconMode === "text" ? "active" : ""} onClick={() => { setSelectedFavicon(null); setSiteDraft({ ...siteDraft, iconMode: "text", iconValue: "站" }); }}>文字图标</button>
                <button type="button" className={usesR2Icon ? "active" : ""} disabled={!usesR2Icon}>R2 图标</button>
              </div></fieldset>
              {!usesR2Icon && <fieldset><legend>图标颜色</legend><div className="color-picker">
                {COLOR_PRESETS.map((color) => <button key={color} type="button" className={siteDraft.iconColor === color ? "active" : ""} aria-label={`使用颜色 ${color}`} style={{ backgroundColor: color }} onClick={() => setSiteDraft({ ...siteDraft, iconColor: color })} />)}
                <input type="color" value={siteDraft.iconColor} aria-label="自定义图标颜色" onChange={(event) => setSiteDraft({ ...siteDraft, iconColor: event.target.value.toUpperCase() })} />
              </div></fieldset>}
              {!selectedFavicon && siteDraft.iconMode === "icon" ? <>
                <label>图标库代码<input value={siteDraft.iconValue} maxLength={80} placeholder="ri:blogger-fill" onChange={(event) => setSiteDraft({ ...siteDraft, iconValue: event.target.value })} /><small>支持 Iconify 代码，例如 ri:github-fill</small></label>
                <div className="icon-presets" aria-label="常用网站图标">{SITE_ICON_PRESETS.map((icon) => <button key={icon} type="button" className={siteDraft.iconValue === icon ? "active" : ""} title={icon} onClick={() => setSiteDraft({ ...siteDraft, iconValue: icon })}><DynamicIcon code={icon} size={19} /></button>)}</div>
              </> : !selectedFavicon && siteDraft.iconMode === "text" ? <label>图标文字<input value={siteDraft.iconValue} maxLength={8} placeholder="1 至 4 个字符" onChange={(event) => setSiteDraft({ ...siteDraft, iconValue: event.target.value })} /></label> : null}
            </> : <>
              <div className="manager-preview social-preview"><DynamicIcon code={socialDraft.icon} size={28} /><span>{socialDraft.name || "社交方式"}</span></div>
              <label>名称<input value={socialDraft.name} maxLength={80} placeholder="例如 Github" autoFocus onChange={(event) => setSocialDraft({ ...socialDraft, name: event.target.value })} /></label>
              <label>地址<input value={socialDraft.url} maxLength={500} placeholder="https://… 或 mailto:…" onChange={(event) => setSocialDraft({ ...socialDraft, url: event.target.value })} /></label>
              <label>图标库代码<input value={socialDraft.icon} maxLength={80} placeholder="ri:github-fill" onChange={(event) => setSocialDraft({ ...socialDraft, icon: event.target.value })} /><small>可以直接填写 Iconify 图标代码</small></label>
              <div className="icon-presets" aria-label="常用社交图标">{SOCIAL_ICON_PRESETS.map((icon) => <button key={icon} type="button" className={socialDraft.icon === icon ? "active" : ""} title={icon} onClick={() => setSocialDraft({ ...socialDraft, icon })}><DynamicIcon code={icon} size={19} /></button>)}</div>
            </>}
          </div>
          <footer>
            {onDelete ? <AnimateIcon asChild><button type="button" className="delete-button" disabled={saving || importingFavicon} onClick={onDelete}><TrashIcon size={16} />删除</button></AnimateIcon> : <span />}
            <div><button type="button" className="cancel-button" disabled={saving || importingFavicon} onClick={onClose}>取消</button><button type="submit" className="primary-button" disabled={saving || importingFavicon}>{saving ? "保存中…" : importingFavicon ? "存储图标中…" : "保存"}</button></div>
          </footer>
        </form>
      </motion.section>
    </motion.div>,
    document.body,
  );
}

export default function LinkManagerDialog(props: Props) {
  if (!props.open) return null;
  if (props.kind === "site") {
    const dialogKey = `site:${props.initialScope || "public"}:${props.autoFetchFavicon ? "auto" : "std"}:${props.initial ? JSON.stringify(props.initial) : "new"}`;
    return (
      <LinkManagerDialogBody
        key={dialogKey}
        kind="site"
        initial={props.initial}
        isEditing={props.isEditing}
        categories={props.categories}
        initialScope={props.initialScope}
        allowScopeSwitch={props.allowScopeSwitch}
        autoFetchFavicon={props.autoFetchFavicon}
        saving={props.saving}
        onClose={props.onClose}
        onSave={props.onSave}
        onDelete={props.onDelete}
      />
    );
  }
  const dialogKey = `social:${props.initial ? JSON.stringify(props.initial) : "new"}`;
  return (
    <LinkManagerDialogBody
      key={dialogKey}
      kind="social"
      initial={props.initial}
      saving={props.saving}
      onClose={props.onClose}
      onSave={props.onSave}
      onDelete={props.onDelete}
    />
  );
}
