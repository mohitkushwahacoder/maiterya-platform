import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { ArticlesDemo, type Article, type ArticleBlock } from "@core/repos/articles";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { ArticleEditor, type EditorBlock } from "@ui/article-editor";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Edit article" };
export const dynamic = "force-dynamic";

const articles = new ArticlesDemo();

function toEditorBlocks(api: ArticleBlock[]): EditorBlock[] {
  return api.map((b) => {
    if (b.kind === "list") return { kind: "list", text: b.items.join("\n") };
    if (b.kind === "callout") return { kind: "callout", text: b.text, title: b.title, variant: b.variant };
    return { kind: b.kind, text: b.text };
  });
}

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user) || !can(user, "content.draft")) redirect("/app/admin");

  const { id } = await params;
  const article: Article | null = await articles.get(id);
  if (!article) redirect("/app/admin/articles");

  return (
    <AdminLayout
      user={user}
      current="articles"
      title={article.status === "draft" || article.status === "returned" ? "Edit article" : "Article"}
      sub={
        <>
          Status: <span className={`status-chip status-${article.status}`}>{article.status}</span>
          {" · by "}{article.authorName}
          {article.reviewerName ? ` · reviewed by ${article.reviewerName}` : ""}
        </>
      }
    >
      <ArticleEditor
        initial={{
          id: article.id,
          status: article.status,
          title: article.title,
          titleHi: article.titleHi ?? "",
          slug: article.slug,
          excerpt: article.excerpt,
          excerptHi: article.excerptHi ?? "",
          category: article.category,
          missionArea: article.missionArea,
          safetyCritical: article.safetyCritical,
          blocks: toEditorBlocks(article.body),
          blocksHi: article.bodyHi ? toEditorBlocks(article.bodyHi) : null,
        }}
      />
    </AdminLayout>
  );
}
