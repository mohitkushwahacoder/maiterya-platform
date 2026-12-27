import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { ArticleEditor } from "@ui/article-editor";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — New article" };
export const dynamic = "force-dynamic";

export default async function NewArticlePage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user) || !can(user, "content.draft")) redirect("/app/admin");

  return (
    <AdminLayout
      user={user}
      current="articles"
      title="New article"
      sub="Write in plain blocks — no code or formatting syntax needed. Your work saves as a draft."
    >
      <ArticleEditor
        initial={{
          title: "",
          titleHi: "",
          slug: "",
          excerpt: "",
          excerptHi: "",
          category: "environment",
          missionArea: "climate",
          safetyCritical: false,
          blocks: [{ kind: "paragraph", text: "" }],
          blocksHi: null,
        }}
      />
    </AdminLayout>
  );
}
