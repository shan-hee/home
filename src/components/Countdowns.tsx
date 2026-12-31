import { FormEvent, useMemo, useState } from "react";
import { AnimateIcon, CalendarIcon, PencilIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { saveSiteContentSection } from "@/services/siteContentEditor";
import { useAuthStore } from "@/stores/auth";
import { useSiteContentStore } from "@/stores/siteContent";
import type { CountdownItem } from "@/typings/siteContent";
import { toast } from "@/ui/toast";
import "@/components/Countdowns.scss";

const DAY_MS = 86_400_000;

const parseLocalMidnight = (isoDate: string) => {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year || 1970, (month || 1) - 1, day || 1).getTime();
};

const todayIsoDate = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const createCountdownId = () => (
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `cd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
);

export default function Countdowns() {
  const countdowns = useSiteContentStore((state) => state.snapshot.sections.countdowns);
  const authenticated = useAuthStore((state) => state.status === "authenticated" || state.status === "offline-owner");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [targetDate, setTargetDate] = useState(todayIsoDate);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const items = useMemo(() => {
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return countdowns
      .map((item) => {
        const diffDays = Math.round((parseLocalMidnight(item.targetDate) - todayMidnight) / DAY_MS);
        return { item, diffDays };
      })
      .sort((a, b) => {
        const aFuture = a.diffDays >= 0;
        const bFuture = b.diffDays >= 0;
        if (aFuture && !bFuture) return -1;
        if (!aFuture && bFuture) return 1;
        return aFuture ? a.diffDays - b.diffDays : b.diffDays - a.diffDays;
      });
  }, [countdowns]);

  const resetForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setTitle("");
    setTargetDate(todayIsoDate());
    setNote("");
  };

  const openEdit = (item: CountdownItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setTargetDate(item.targetDate);
    setNote(item.note || "");
    setFormOpen(true);
  };

  const submitForm = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const cleanTitle = title.trim();
    const cleanNote = note.trim();
    if (!cleanTitle) return toast.error("请填写倒数日标题");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return toast.error("请选择有效日期");
    if (!editingId && countdowns.length >= 30) return toast.error("最多保存 30 个倒数日");

    const entry: CountdownItem = {
      id: editingId || createCountdownId(),
      title: cleanTitle.slice(0, 60),
      targetDate,
      ...(cleanNote ? { note: cleanNote.slice(0, 120) } : {}),
    };
    const next = editingId
      ? countdowns.map((item) => (item.id === editingId ? entry : item))
      : [...countdowns, entry];

    setSaving(true);
    try {
      await saveSiteContentSection("countdowns", next);
      toast.success(editingId ? "倒数日已更新" : "倒数日已添加");
      resetForm();
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "保存倒数日失败");
    } finally {
      setSaving(false);
    }
  };

  const removeItem = async (id: string) => {
    if (saving) return;
    setSaving(true);
    try {
      const next = countdowns.filter((item) => item.id !== id);
      await saveSiteContentSection("countdowns", next);
      if (editingId === id) resetForm();
      toast.success("已删除倒数日");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "删除失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="countdowns">
      <div className="countdowns-header">
        <div className="title">
          <CalendarIcon size={20} animateOnHover />
          <span>倒数日 / 纪念日</span>
        </div>
        {authenticated && (
          <AnimateIcon asChild>
            <button
              type="button"
              className="add-trigger"
              onClick={() => (formOpen ? resetForm() : setFormOpen(true))}
            >
              <PlusIcon size={14} />
              {formOpen ? "收起" : "新增"}
            </button>
          </AnimateIcon>
        )}
      </div>

      {authenticated && formOpen && (
        <form className="countdown-form" onSubmit={(event) => void submitForm(event)}>
          <div className="form-row">
            <input
              type="text"
              value={title}
              maxLength={60}
              placeholder="标题，例如：新年、博客周年"
              onChange={(event) => setTitle(event.target.value)}
            />
            <input
              type="date"
              value={targetDate}
              aria-label="目标日期"
              onChange={(event) => setTargetDate(event.target.value)}
            />
          </div>
          <div className="form-row">
            <input
              type="text"
              value={note}
              maxLength={120}
              placeholder="备注（可选）"
              onChange={(event) => setNote(event.target.value)}
            />
            <button type="submit" disabled={saving}>
              {saving ? "保存中…" : editingId ? "更新" : "添加"}
            </button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <p className="countdowns-empty">
          {authenticated ? "还没有倒数日，点击右上角「新增」添加重要日期" : "暂无公开倒数日"}
        </p>
      ) : (
        <ul className="countdown-list">
          {items.map(({ item, diffDays }) => {
            const statusClass = diffDays === 0 ? "is-today" : diffDays > 0 ? "is-upcoming" : "is-past";
            return (
              <li key={item.id} className={`countdown-card ${statusClass}`}>
                <div className="countdown-info">
                  <div className="countdown-title-row">
                    <strong>{item.title}</strong>
                    <span className="countdown-date">{item.targetDate}</span>
                  </div>
                  {item.note && <p className="countdown-note">{item.note}</p>}
                </div>
                <div className="countdown-right">
                  <div className="countdown-days">
                    {diffDays === 0 ? (
                      <span className="today-tag">就是今天</span>
                    ) : (
                      <>
                        <span className="days-prefix">{diffDays > 0 ? "还有" : "已过"}</span>
                        <strong className="days-number">{Math.abs(diffDays)}</strong>
                        <span className="days-unit">天</span>
                      </>
                    )}
                  </div>
                  {authenticated && (
                    <div className="countdown-actions">
                      <AnimateIcon asChild>
                        <button type="button" aria-label={`编辑 ${item.title}`} disabled={saving} onClick={() => openEdit(item)}>
                          <PencilIcon size={14} />
                        </button>
                      </AnimateIcon>
                      <AnimateIcon asChild>
                        <button type="button" className="danger" aria-label={`删除 ${item.title}`} disabled={saving} onClick={() => void removeItem(item.id)}>
                          <TrashIcon size={14} />
                        </button>
                      </AnimateIcon>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
