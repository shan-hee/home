import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { Copy, Quote, Refresh } from "@icon-park/react";
import { getHitokoto } from "@/api";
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
  const manualController = useRef<AbortController | null>(null);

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
      toast.success("已复制一言");
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <div className="hitokoto cards">
      <Quote className="quote-icon quote-start" size={18} aria-hidden="true" />
      <div className="hitokoto-actions">
        {config.mode === "remote" && (
          <button
            type="button"
            className={refreshing ? "is-spinning" : undefined}
            aria-label="换一句一言"
            title="换一句"
            disabled={refreshing}
            onClick={(event) => void refreshQuote(event)}
          >
            <Refresh theme="outline" size="14" />
          </button>
        )}
        <button
          type="button"
          aria-label="复制一言"
          title="复制一言"
          onClick={(event) => void copyQuote(event)}
        >
          <Copy theme="outline" size="14" />
        </button>
      </div>
      <div className="content">
        <span className="text">{data.text}</span>
        <span className="from">-「&nbsp;{data.from}&nbsp;」</span>
      </div>
      <Quote className="quote-icon quote-end" size={18} aria-hidden="true" />
    </div>
  );
}
