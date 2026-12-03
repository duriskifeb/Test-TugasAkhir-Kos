import type { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

/** Foto sampul hanya sah bila berada di folder pengguna sendiri di bucket tenant-assets. */
export function isOwnCoverUrl(url: unknown, userId: string): url is string {
  if (typeof url !== "string" || url.length > 1000) return false;
  const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/tenant-assets/${userId}/`;
  return url.startsWith(prefix) && /^[\w\-/.]+$/.test(url.slice(prefix.length)) && !url.includes("..");
}

/**
 * Memasang (atau menghapus, bila null) foto sampul di konten hero tanpa mengubah isi hero lainnya.
 * Galeri tidak disentuh sama sekali.
 */
export async function setHeroCover(supabase: SupabaseServer, tenantId: string, coverUrl: string | null): Promise<string | null> {
  const { data: rows, error } = await supabase
    .from("page_sections")
    .select("id, content")
    .eq("tenant_id", tenantId)
    .eq("section_type", "hero");
  if (error) return error.message;

  for (const row of rows ?? []) {
    const content = row.content && typeof row.content === "object" && !Array.isArray(row.content) ? { ...row.content } : {};
    if (coverUrl) content.imageUrl = coverUrl;
    else delete content.imageUrl;
    const { error: updateError } = await supabase.from("page_sections").update({ content: content as Json }).eq("id", row.id);
    if (updateError) return updateError.message;
  }
  return null;
}
