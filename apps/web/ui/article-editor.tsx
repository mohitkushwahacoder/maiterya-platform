"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

/* ── Article editor for non-technical writers: structured blocks instead of
   HTML/Markdown. Writers type plain text, pick a block kind, reorder with
   buttons, see a live preview, and submit for review when ready. ── */

export type BlockKind = "paragraph" | "heading" | "list" | "callout";

export interface EditorBlock {
  kind: BlockKind;
  text: string;
  variant?: "info" | "warn";
  title?: string;
  items?: string[];
}

export interface ArticleForm {
  id?: string;
  title: string;
  titleHi: string;
  slug: string;
  excerpt: string;
  excerptHi: string;
  category: string;
  missionArea: "climate" | "child_rights";
  safetyCritical: boolean;
  blocks: EditorBlock[];
  blocksHi: EditorBlock[] | null;
  status?: string;
}

const CATEGORIES = ["environment", "rights", "education", "health", "how-to", "research"];
const BLOCK_HELP: Record<BlockKind, string> = {
  paragraph: "A normal paragraph of text.",
  heading: "A section heading — breaks long articles into readable parts.",
  list: "A bullet list (one point per line).",
  callout: "A highlighted box for warnings or important notes.",
};

function blocksToApi(blocks: EditorBlock[]) {
  return blocks.map((b) => {
    if (b.kind === "list") {
      return {
        kind: "list",
        items: b.text.split("\n").map((s) => s.trim()).filter(Boolean),
      };
    }
    if (b.kind === "callout") {
      return { kind: "callout", variant: b.variant ?? "info", ...(b.title ? { title: b.title } : {}), text: b.text };
    }
    return { kind: b.kind, text: b.text };
  });
}

function apiToBlocks(api: { kind: string; text?: string; title?: string; variant?: string; items?: string[] }[]): EditorBlock[] {
  return api.map((b) => {
    if (b.kind === "list") return { kind: "list" as const, text: (b.items ?? []).join("\n") };
    if (b.kind === "callout") return { kind: "callout" as const, text: b.text ?? "", title: b.title, variant: (b.variant as "info" | "warn") ?? "info" };
    return { kind: b.kind as BlockKind, text: b.text ?? "" };
  });
}

export function ArticleEditor({ initial }: { initial: ArticleForm }) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [titleHi, setTitleHi] = useState(initial.titleHi);
  const [slug, setSlug] = useState(initial.slug);
  const [excerpt, setExcerpt] = useState(initial.excerpt);
  const [excerptHi, setExcerptHi] = useState(initial.excerptHi);
  const [category, setCategory] = useState(initial.category);
  const [missionArea, setMissionArea] = useState(initial.missionArea);
  const [safetyCritical, setSafetyCritical] = useState(initial.safetyCritical);
  const [blocks, setBlocks] = useState<EditorBlock[]>(initial.blocks);
  const [blocksHi, setBlocksHi] = useState<EditorBlock[]>(initial.blocksHi ?? []);
  const [hasHi, setHasHi] = useState(!!initial.blocksHi);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  const isNew = !initial.id;
  const editable = isNew || initial.status === "draft" || initial.status === "returned";
  const canSubmit = initial.status !== "in_review" && initial.status !== "published";

  const wordCount = useMemo(
    () => blocks.reduce((n, b) => n + b.text.split(/\s+/).filter(Boolean).length, 0),
    [blocks],
  );

  function updateBlock(i: number, patch: Partial<EditorBlock>) {
    setBlocks((bs) => bs.map((b, j) => (i === j ? { ...b, ...patch } : b)));
  }
  function moveBlock(i: number, dir: -1 | 1) {
    setBlocks((bs) => {
      const j = i + dir;
      if (j < 0 || j >= bs.length) return bs;
      const copy = [...bs];
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
      return copy;
    });
  }
  function removeBlock(i: number) {
    setBlocks((bs) => bs.filter((_, j) => j !== i));
  }
  function addBlock(kind: BlockKind) {
    setBlocks((bs) => [
      ...bs,
      kind === "list" ? { kind, text: "", items: [] } : { kind, text: "", ...(kind === "callout" ? { variant: "info" as const } : {}) },
    ]);
  }

  function payload() {
    return {
      title,
      slug,
      titleHi,
      excerpt,
      excerptHi,
      category,
      missionArea,
      safetyCritical,
      body: blocksToApi(blocks),
      bodyHi: hasHi && blocksHi.length ? blocksToApi(blocksHi) : null,
    };
  }

  async function save(): Promise<string | null> {
    // client-side guard rails with plain messages
    if (title.trim().length < 4) return "Title needs at least 4 characters.";
    if (excerpt.trim().length < 20) return "The summary needs at least 20 characters so listings look right.";
    if (!blocks.length || blocks.every((b) => !b.text.trim())) return "Add at least one block with some text.";
    const res = await fetch(
      isNew ? "/api/v1/admin/articles" : `/api/v1/admin/articles/${initial.id}`,
      {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload()),
      },
    );
    const body = (await res.json().catch(() => null)) as
      | { article?: { id: string }; error?: { message?: string } }
      | null;
    if (!res.ok) return body?.error?.message ?? "Saving failed — please try again.";
    if (body?.article?.id) return body.article.id;
    return "Saved, but the server did not return an id — reload the list.";
  }

  async function onSave(e?: React.FormEvent) {
    e?.preventDefault();
    setMsg(null);
    setPending(true);
    const idOrErr = await save();
    setPending(false);
    if (typeof idOrErr === "string" && (idOrErr.length === 36 || idOrErr.includes("reload"))) {
      setMsg({ kind: "ok", text: "Saved. You can keep editing or submit for review when ready." });
      if (isNew && idOrErr.length === 36) {
        // replace history so refresh/edit keeps working on the saved article
        window.history.replaceState(null, "", `/app/admin/articles/${idOrErr}`);
        router.refresh();
      }
    } else if (typeof idOrErr === "string") {
      setMsg({ kind: "err", text: idOrErr });
    } else {
      setMsg({ kind: "err", text: idOrErr ?? "Saving failed." });
    }
  }

  async function transition(action: "submit" | "approve" | "return" | "publish" | "unpublish") {
    if (!initial.id) return;
    setMsg(null);
    setPending(true);
    const res = await fetch(`/api/v1/admin/articles/${initial.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const body = (await res.json().catch(() => null)) as
      | { article?: { status: string }; error?: { message?: string } }
      | null;
    setPending(false);
    if (!res.ok) {
      setMsg({ kind: "err", text: body?.error?.message ?? "That action was not allowed." });
      return;
    }
    setMsg({ kind: "ok", text: `Done — the article is now ${body?.article?.status ?? "updated"}.` });
    router.refresh();
    if (action === "submit") router.push("/app/admin/articles?f=review");
  }

  return (
    <form onSubmit={onSave} className="editor">
      <div className="admin-toolbar">
        <button type="button" className={`filter-chip ${tab === "write" ? "" : "btn-ghost"}`} aria-pressed={tab === "write"} onClick={() => setTab("write")}>
          ✍ Write
        </button>
        <button type="button" className={`filter-chip ${tab === "preview" ? "" : "btn-ghost"}`} aria-pressed={tab === "preview"} onClick={() => setTab("preview")}>
          👁 Preview
        </button>
        <span className="text-small" style={{ marginLeft: "auto" }}>{wordCount} words</span>
      </div>

      {tab === "preview" ? (
        <div className="card">
          <span className={`chip ${missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>{category}</span>
          <h1 style={{ marginTop: "0.5rem" }}>{title || "Untitled article"}</h1>
          <p className="lead">{excerpt}</p>
          <div className="article-body">
            {blocks.map((b, i) => {
              if (b.kind === "heading") return <h2 key={i}>{b.text}</h2>;
              if (b.kind === "list")
                return (
                  <ul key={i} className="article-list">
                    {b.text.split("\n").filter((s) => s.trim()).map((it, j) => <li key={j}>{it.trim()}</li>)}
                  </ul>
                );
              if (b.kind === "callout")
                return (
                  <aside key={i} className={`notice ${b.variant === "warn" ? "notice-help" : "notice-info"}`}>
                    {b.title ? <h2>{b.title}</h2> : null}
                    <p>{b.text}</p>
                  </aside>
                );
              return <p key={i}>{b.text}</p>;
            })}
          </div>
        </div>
      ) : (
        <div>
          <div className="field">
            <label htmlFor="ae-title">Title (English) *</label>
            <input id="ae-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} disabled={!editable} />
            <p className="help-text">Shown on the article page and in search results.</p>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="ae-cat">Category</label>
              <select id="ae-cat" value={category} onChange={(e) => setCategory(e.target.value)} disabled={!editable}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ae-mission">Mission</label>
              <select id="ae-mission" value={missionArea} onChange={(e) => setMissionArea(e.target.value as "climate" | "child_rights")} disabled={!editable}>
                <option value="climate">Climate Action</option>
                <option value="child_rights">Child Rights</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="ae-excerpt">Summary (English) *</label>
            <textarea id="ae-excerpt" value={excerpt} onChange={(e) => setExcerpt(e.target.value)} required maxLength={400} rows={3} disabled={!editable} />
            <p className="help-text">One or two sentences shown on the knowledge-centre listing.</p>
          </div>
          <div className="field">
            <label htmlFor="ae-slug">Web address (optional)</label>
            <input id="ae-slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-generated from the title" disabled={!editable} />
            <p className="help-text">Leave empty and we build it from the title, e.g. “why-trees-matter”.</p>
          </div>

          <h2>Article body</h2>
          <p className="help-text">Build the article from simple blocks. Use “+ Add paragraph” as you go.</p>
          <div className="block-tools">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addBlock("paragraph")} disabled={!editable}>+ Add paragraph</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addBlock("heading")} disabled={!editable}>+ Add heading</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addBlock("list")} disabled={!editable}>+ Add list</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addBlock("callout")} disabled={!editable}>+ Add note box</button>
          </div>

          {blocks.map((b, i) => (
            <div key={i} className="editor-block">
              <div className="editor-block-head">
                <span className="kind">{b.kind === "callout" ? `note (${b.variant ?? "info"})` : b.kind}</span>
                <span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveBlock(i, -1)} aria-label="Move up" disabled={i === 0 || !editable}>↑</button>{" "}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveBlock(i, 1)} aria-label="Move down" disabled={i === blocks.length - 1 || !editable}>↓</button>{" "}
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => removeBlock(i)} aria-label="Remove block" disabled={!editable}>Remove</button>
                </span>
              </div>
              {b.kind === "callout" ? (
                <div className="field-row">
                  <div className="field">
                    <label htmlFor={`bt-${i}`}>Note type</label>
                    <select id={`bt-${i}`} value={b.variant ?? "info"} onChange={(e) => updateBlock(i, { variant: e.target.value as "info" | "warn" })} disabled={!editable}>
                      <option value="info">Info (green)</option>
                      <option value="warn">Warning (terracotta)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor={`bti-${i}`}>Note title (optional)</label>
                    <input id={`bti-${i}`} value={b.title ?? ""} onChange={(e) => updateBlock(i, { title: e.target.value })} disabled={!editable} />
                  </div>
                </div>
              ) : null}
              <div className="items">
                <textarea
                  value={b.text}
                  onChange={(e) => updateBlock(i, { text: e.target.value })}
                  rows={b.kind === "heading" ? 1 : b.kind === "paragraph" ? 4 : 3}
                  placeholder={
                    b.kind === "list" ? "One item per line…" :
                    b.kind === "heading" ? "e.g. What one tree changes" :
                    "Write here…"
                  }
                  disabled={!editable}
                />
                <p className="help-text">{BLOCK_HELP[b.kind]}</p>
              </div>
            </div>
          ))}

          <h2>हिन्दी version (optional)</h2>
          <label className="checkbox-label">
            <input type="checkbox" checked={hasHi} onChange={(e) => setHasHi(e.target.checked)} disabled={!editable} />
            This article has a Hindi version
          </label>
          {hasHi ? (
            <>
              <div className="field">
                <label htmlFor="ae-titlehi">शीर्षक (हिन्दी)</label>
                <input id="ae-titlehi" value={titleHi} onChange={(e) => setTitleHi(e.target.value)} lang="hi" disabled={!editable} />
              </div>
              <div className="field">
                <label htmlFor="ae-excerpthi">सारांश (हिन्दी)</label>
                <textarea id="ae-excerpthi" value={excerptHi} onChange={(e) => setExcerptHi(e.target.value)} lang="hi" rows={2} disabled={!editable} />
              </div>
              <p className="help-text">
                Hindi body blocks mirror the English order. {blocksHi.length}/{blocks.length} translated —
                add them below as the writer completes each part.
              </p>
              {blocks.map((b, i) => (
                <div key={`hi-${i}`} className="editor-block">
                  <div className="editor-block-head">
                    <span className="kind">हिन्दी · {b.kind}</span>
                    <span className="text-small text-muted">{b.text.slice(0, 40)}…</span>
                  </div>
                  <textarea
                    value={blocksHi[i]?.text ?? ""}
                    onChange={(e) => {
                      setBlocksHi((bs) => {
                        const copy = [...bs];
                        while (copy.length < i) copy.push({ kind: b.kind, text: "" });
                        copy[i] = { kind: b.kind, text: e.target.value };
                        return copy;
                      });
                    }}
                    rows={2}
                    lang="hi"
                    placeholder="हिन्दी अनुवाद यहाँ लिखें…"
                    disabled={!editable}
                  />
                </div>
              ))}
            </>
          ) : null}

          <div className="field">
            <label className="checkbox-label">
              <input type="checkbox" checked={safetyCritical} onChange={(e) => setSafetyCritical(e.target.checked)} disabled={!editable} />
              Safety-critical (child safety guidance — needs a content reviewer’s approval before publishing)
            </label>
          </div>
        </div>
      )}

      <div className="save-bar">
        {msg ? <p className={msg.kind === "ok" ? "msg-ok" : "form-error"} role="status" style={{ margin: 0 }}>{msg.text}</p> : null}
        {editable ? (
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Saving…" : "Save draft"}
          </button>
        ) : null}
        {canSubmit && initial.id ? (
          <button type="button" className="btn btn-secondary" onClick={() => transition("submit")} disabled={pending}>
            Submit for review
          </button>
        ) : null}
        {initial.id && initial.status === "in_review" ? (
          <>
            <button type="button" className="btn btn-primary" onClick={() => transition("approve")} disabled={pending}>
              Approve
            </button>
            <button type="button" className="btn btn-danger" onClick={() => transition("return")} disabled={pending}>
              Return to writer
            </button>
          </>
        ) : null}
        {initial.id && (initial.status === "approved" || initial.status === "scheduled") ? (
          <button type="button" className="btn btn-primary" onClick={() => transition("publish")} disabled={pending}>
            Publish now
          </button>
        ) : null}
        {initial.id && initial.status === "published" ? (
          <button type="button" className="btn btn-ghost" onClick={() => transition("unpublish")} disabled={pending}>
            Unpublish (archive)
          </button>
        ) : null}
        {initial.status === "published" ? (
          <a className="btn btn-outline btn-sm" href={`/knowledge/${slug}`} target="_blank" rel="noreferrer">
            View on site ↗
          </a>
        ) : null}
      </div>
    </form>
  );
}
