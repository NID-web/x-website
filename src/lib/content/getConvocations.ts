// History's convocation numbers, for the slideshow's "1978 • Batch 45"
// (STAGE-0-NOTES §175). The number is on a record's own `detail`
// (`convocationNumber`); the list in History's document does not carry it, so
// each record is fetched: 48 documents, cmsFetch's, so once per build and once
// per refresh. Backend ask: the number on the list's card, as a discipline's
// `seats` and a book's `book` are, and these fetches go.
//
// The CMS's content: a record without a number shows its year alone, never a
// number worked out here. The year cannot give it — the 45th Convocation was in
// January 2026, and counting the 48 records from 1978 makes 2025 the 48th.
import { logDetail } from "@/lib/api/build-mode";
import { cmsFetch } from "@/lib/api/client";
import { convocationNumber, isPublicContentResponse } from "@/lib/api/types";

/** Each record's number, by its slug; records without one are left out. In a
 *  FIXTURE build there is no CMS to ask, and so no numbers. */
export async function getConvocationNumbers(slugs: readonly string[]): Promise<Record<string, number>> {
  const records = await Promise.all(
    slugs.map((slug) => cmsFetch(`/public/content/${slug}`, isPublicContentResponse)),
  );
  const numbers: Record<string, number> = {};
  records.forEach((record, i) => {
    const n = record ? convocationNumber(record) : null;
    const slug = slugs[i];
    if (n !== null && slug) numbers[slug] = n;
  });
  if (slugs.length) {
    logDetail(`[cms] convocation numbers: ${Object.keys(numbers).length} of ${slugs.length} records`);
  }
  return numbers;
}
