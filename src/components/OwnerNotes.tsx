import { FormEvent, KeyboardEvent, useState } from "react";
import { AnimateIcon, CircleCheckIcon, LockIcon, NotebookIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { savePrivateContentSection } from "@/services/siteContentEditor";
import { usePrivateContentStore } from "@/stores/privateContent";
import type { OwnerNotesConfig, OwnerTodoItem } from "@/typings/siteContent";
import { toast } from "@/ui/toast";
import "@/components/OwnerNotes.scss";

const createTodoId = () => (
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `td-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
);

export default function OwnerNotes() {
  const ownerNotes = usePrivateContentStore((state) => state.sections.ownerNotes);
  const [newTodoText, setNewTodoText] = useState("");
  const [draftText, setDraftText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const textValue = draftText ?? ownerNotes.text;
  const textDirty = draftText !== null && draftText !== ownerNotes.text;
  const completedCount = ownerNotes.todos.filter((item) => item.done).length;

  const persistNotes = async (next: OwnerNotesConfig, successMessage?: string) => {
    setSaving(true);
    try {
      await savePrivateContentSection("ownerNotes", next);
      if (successMessage) toast.success(successMessage);
      return true;
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "保存便签失败");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const addTodo = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const clean = newTodoText.trim();
    if (!clean) return;
    if (ownerNotes.todos.length >= 100) return toast.error("待办事项最多保存 100 条");
    const item: OwnerTodoItem = {
      id: createTodoId(),
      text: clean.slice(0, 200),
      done: false,
    };
    const ok = await persistNotes({
      text: textValue,
      todos: [item, ...ownerNotes.todos],
    });
    if (ok) {
      setNewTodoText("");
      if (textDirty) setDraftText(null);
    }
  };

  const toggleTodo = async (id: string) => {
    if (saving) return;
    const todos = ownerNotes.todos.map((item) => (
      item.id === id ? { ...item, done: !item.done } : item
    ));
    const ok = await persistNotes({ text: textValue, todos });
    if (ok && textDirty) setDraftText(null);
  };

  const removeTodo = async (id: string) => {
    if (saving) return;
    const todos = ownerNotes.todos.filter((item) => item.id !== id);
    const ok = await persistNotes({ text: textValue, todos });
    if (ok && textDirty) setDraftText(null);
  };

  const clearCompleted = async () => {
    if (saving || completedCount === 0) return;
    const todos = ownerNotes.todos.filter((item) => !item.done);
    const ok = await persistNotes({ text: textValue, todos }, "已清理完成的待办");
    if (ok && textDirty) setDraftText(null);
  };

  const saveMemo = async () => {
    if (saving || !textDirty) return;
    const ok = await persistNotes(
      { text: textValue.slice(0, 8000), todos: ownerNotes.todos },
      "便签已保存",
    );
    if (ok) setDraftText(null);
  };

  const onMemoKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void saveMemo();
    }
  };

  return (
    <div className="owner-notes">
      <div className="notes-header">
        <div className="title">
          <NotebookIcon size={20} animateOnHover />
          <span>便签与待办</span>
        </div>
        <span className="private-pill"><LockIcon size={12} />仅站长可见</span>
      </div>

      <section className="notes-block">
        <div className="block-head">
          <span>待办清单（{ownerNotes.todos.length - completedCount} 项未完成）</span>
          {completedCount > 0 && (
            <button type="button" className="text-btn" disabled={saving} onClick={() => void clearCompleted()}>
              清理已完成 ({completedCount})
            </button>
          )}
        </div>
        <form className="todo-add" onSubmit={(event) => void addTodo(event)}>
          <input
            type="text"
            value={newTodoText}
            maxLength={200}
            placeholder="记一条待办，回车添加…"
            onChange={(event) => setNewTodoText(event.target.value)}
          />
          <AnimateIcon asChild>
            <button type="submit" disabled={saving || !newTodoText.trim()} aria-label="添加待办">
              <PlusIcon size={15} />
            </button>
          </AnimateIcon>
        </form>
        {ownerNotes.todos.length > 0 && (
          <ul className="todo-list">
            {ownerNotes.todos.map((item) => (
              <li key={item.id} className={item.done ? "is-done" : undefined}>
                <AnimateIcon asChild>
                  <button
                    type="button"
                    className="todo-toggle"
                    disabled={saving}
                    aria-label={item.done ? `标记「${item.text}」为未完成` : `完成「${item.text}」`}
                    onClick={() => void toggleTodo(item.id)}
                  >
                    <CircleCheckIcon size={16} checked={item.done} />
                    <span>{item.text}</span>
                  </button>
                </AnimateIcon>
                <AnimateIcon asChild>
                  <button
                    type="button"
                    className="todo-delete"
                    disabled={saving}
                    aria-label={`删除「${item.text}」`}
                    onClick={() => void removeTodo(item.id)}
                  >
                    <TrashIcon size={14} />
                  </button>
                </AnimateIcon>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="notes-block memo-block">
        <div className="block-head">
          <span>随手便签</span>
          <div className="memo-meta">
            <span>{textValue.length}/8000</span>
            <button type="button" className="save-btn" disabled={saving || !textDirty} onClick={() => void saveMemo()}>
              {saving ? "保存中…" : textDirty ? "保存便签" : "已同步"}
            </button>
          </div>
        </div>
        <textarea
          value={textValue}
          maxLength={8000}
          rows={5}
          placeholder="记录灵感、临时片段或备忘（Ctrl/Cmd + S 快速保存）…"
          onChange={(event) => setDraftText(event.target.value)}
          onKeyDown={onMemoKeyDown}
        />
      </section>
    </div>
  );
}
