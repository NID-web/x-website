// The memo for the list indexes the route gate reads (the article feed, the
// faculty list, the labs, the disciplines, the published index).
//
// Per RENDER in a build and on a LIVE server (STAGE-0-NOTES §133). They used
// to be per process, which is right for a build (a fresh process, a CMS that
// cannot change mid-build) and wrong for `next start`, where a process lives
// for weeks: the first value would be served forever, whatever the CMS says.
// Per render costs a build no requests: the documents underneath are memoised
// per process inside client.ts's cache, and every page still records their
// tags because it still makes the cmsFetch call.
//
// Per PROCESS under `next dev`, as before: one dev page load would otherwise
// re-read every list and every CMS-owned document, and the API allows 100
// requests a minute. Restart `next dev` to see a list change. Per language too
// (§136): the lists come in the page's language, and a process-wide value
// would serve the first language visited to both.
//
// Registering with the route gate is per render too (links.ts): do it in the
// accessor, after the memo, never inside `load`, or a dev render that got the
// value from the memo would register nothing.
import { cache } from "react";
import { IS_BUILD, IS_SERVER_RUNTIME } from "@/lib/api/build-mode";
import { cmsLang } from "@/lib/api/lang";

export function renderMemo<T>(load: () => Promise<T>): () => Promise<T> {
  if (IS_BUILD || IS_SERVER_RUNTIME) return cache(load);
  const once = new Map<string, Promise<T>>();
  return async () => {
    const lang = await cmsLang();
    let pending = once.get(lang);
    if (!pending) {
      pending = load();
      once.set(lang, pending);
    }
    return pending;
  };
}
