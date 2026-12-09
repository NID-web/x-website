// The CMS's webhook (STAGE-0-NOTES §133). The CMS calls this when content
// changes, and the pages that read it refresh, without a build:
//
//   POST /api/revalidate
//   Authorization: Bearer <CMS_REVALIDATE_SECRET>
//   { "event": "update" | "status" | "chrome" | "all", "slug"?, "previousSlug"?, "contentType"? }
//
// What each event refreshes is cms-tags.ts's tagsForEvent; the full contract,
// for the backend, is in DEVELOPER-MANUAL. Outside [locale] and outside the
// proxy's matcher (src/proxy.ts skips /api): it is the one dynamic (ƒ) route.
//
// revalidateTag(tag, "max") is stale-while-revalidate: the next visit to an
// affected page is still served the old version while the new one renders,
// and the visit after that shows the change (measured, §133). An editor checking
// their edit sees it on the second load. That is the design, not a bug. "max"
// rather than { expire: 0 }: if the CMS cannot be reached at that moment, the
// stale page goes on being served instead of the visitor waiting on a render
// that fails.
import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { tagsForEvent } from "@/lib/api/cms-tags";

/** Constant-time, whatever the lengths: both sides hashed to 32 bytes first. */
function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

export async function POST(request: Request) {
  const secret = process.env.CMS_REVALIDATE_SECRET?.trim();
  if (!secret) {
    console.error("[cms] revalidate: CMS_REVALIDATE_SECRET is not set on this server; webhook refused");
    return Response.json({ error: "revalidation is not configured on this server" }, { status: 503 });
  }
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !sameSecret(auth.slice("Bearer ".length).trim(), secret)) {
    return Response.json({ error: "unauthorised" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "body is not JSON" }, { status: 400 });
  }
  const result = tagsForEvent(body);
  if ("error" in result) return Response.json({ error: result.error }, { status: 400 });

  for (const tag of result.tags) revalidateTag(tag, "max");
  console.info(`[cms] revalidate: ${JSON.stringify(body)} → ${result.tags.join(", ")}`);
  return Response.json({ revalidated: result.tags });
}
