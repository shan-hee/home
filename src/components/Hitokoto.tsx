import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { getHitokoto } from "@/api";
import { AnimateIcon, CheckIcon, CopyIcon, QuoteIcon, RefreshIcon } from "@/components/icons";
import { useSiteContentStore } from "@/stores/siteContent";
import { toast } from "@/ui/toast";
import "@/components/Hitokoto.scss";

export default function Hitokoto() {
  const config = useSiteContentStore((state) => state.snapshot.sections.hitokoto);
  const revision = useSiteContentStore((state) => state.snapshot.sectionRevisions.hitokoto);
  const fallbackText = config.mode === "fixed" ? config.fixedText || config.fallbackText : config.fallbackText;
  const fallbackFrom = config.mode === "fixed" ? config.fixedFrom || config.fallbackFrom : config.fallbackFrom;
  const [remote, setRemote] = useState<{ revision: number; text: string; from: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const manualController = useRef<AbortController | null>(null);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    if (config.mode === "fixed") return;
    const controller = new AbortController();
    void getHitokoto(revision, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setRemote({ revision, text: result.hitokoto, from: result.from });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          toast.error("一言获取失败");
          setRemote(null);
        }
      });
    return () => controller.abort();
  }, [config.mode, revision]);

  useEffect(() => () => {
    manualController.current?.abort();
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
  }, []);

  const data = config.mode === "remote" && remote?.revision === revision
    ? { text: remote.text, from: remote.from }
    : { text: fallbackText, from: fallbackFrom };

  const refreshQuote = async (event: MouseEvent) => {
    event.stopPropagation();
    if (refreshing || config.mode === "fixed") return;
    manualController.current?.abort();
    const controller = new AbortController();
    manualController.current = controller;
    setRefreshing(true);
    try {
      const result = await getHitokoto(revision, controller.signal, true);
      if (!controller.signal.aborted) {
        setRemote({ revision, text: result.hitokoto, from: result.from });
      }
    } catch {
      if (!controller.signal.aborted) toast.error("刷新一言失败");
    } finally {
      if (manualController.current === controller) setRefreshing(false);
    }
  };

  const copyQuote = async (event: MouseEvent) => {
    event.stopPropagation();
    const content = `${data.text} —— ${data.from}`;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1800);
      toast.success("已复制一言");
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <div className="hitokoto cards">
      <QuoteIcon className="quote-icon quote-start" size={16} />
      <div className="hitokoto-actions">
        {config.mode === "remote" && (
          <AnimateIcon asChild>
            <button
              type="button"
              aria-label="换一句一言"
              title="换一句"
              disabled={refreshing}
              onClick={(event) => void refreshQuote(event)}
            >
              <RefreshIcon size={14} spin={refreshing} />
            </button>
          </AnimateIcon>
        )}
        <AnimateIcon asChild>
          <button
            type="button"
            aria-label="复制一言"
            title={copied ? "已复制" : "复制一言"}
            onClick={(event) => void copyQuote(event)}
          >
            {copied ? <CheckIcon key="copied" size={14} drawOnMount /> : <CopyIcon key="copy" size={14} />}
          </button>
        </AnimateIcon>
      </div>
      <div className="content">
        <span className="text">{data.text}</span>
        <span className="from">-「&nbsp;{data.from}&nbsp;」</span>
      </div>
      <QuoteIcon className="quote-icon quote-end" size={16} />
    </div>
  );
}
