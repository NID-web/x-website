// The one door to the CMS API. Server-only by construction: every caller is a
// Server Component or generateMetadata, run in Node at build time and, since
// STAGE-0-NOTES §133, again when `next start` refreshes a page from the CMS
// (ISR) — so browser CORS never applies (no `NEXT_PUBLIC_` variable, no client
// fetch).
//
// A failure means three different things:
//   LIVE build     it ends the build — a fallback there ships a fraction of the
//                  site with exit 0 (build-mode.ts);
//   next start     it throws, and Next keeps serving the page's last good
//                  version (§133): never a fixture, never an empty page;
//   next dev       one `[cms]` warning and a null, and the caller keeps its
//                  static content. CMS_REQUIRED=true throws here too.
//
// Responses are cached with tags (cmsCached, cms-tags.ts) in a LIVE build and
// on the server that serves it, refreshed after CMS_REVALIDATE_SECONDS or when
// the CMS's webhook revalidates a tag (src/app/api/revalidate/route.ts).
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import {
  IS_BUILD,
  cmsCacheOn,
  cmsRevalidateSeconds,
  liveRuntime,
  report,
  runtimeFailure,
  strictBuild,
} from "@/lib/api/build-mode";
import { onceAcrossBuild } from "@/lib/api/build-cache";
import { CMS_TAG, PAGES_TAG, nowTag, tagsFor } from "@/lib/api/cms-tags";
import { cmsLang, withLang } from "@/lib/api/lang";

/** Per attempt, documents and media HEADs alike. Successes never come near it:
 *  p99 1.9s alone, 8.6s at worst with 24 requests in flight (STAGE-0-NOTES
 *  §84). What it catches are hangs, which a longer wait would only delay. */
export const CMS_TIMEOUT_MS = 10_000;

/** CMS_API_URL parsed, or null for the "no CMS" mode. Routes sit at the root
 *  (`/public/...`), so the value carries no `/api` segment. */
export function cmsBaseUrl(): URL | null {
  const raw = process.env.CMS_API_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw.replace(/\/+$/, ""));
  } catch {
    return fail("CMS_API_URL", `not a URL: ${raw}`);
  }
}

/** Headers for a request to the CMS API. `X-Site-Key` (SITE_SERVER_KEY, set by
 *  the backend) exempts this server from the API's 1000-a-minute limit per
 *  address: every visitor's search and every page refresh reach the API from
 *  here. Unset, requests still work, counted against the limit. Server-only:
 *  never a NEXT_PUBLIC_ variable, and never sent to a host that is not the
 *  API's (media.ts follows redirects to other hosts). */
export function cmsHeaders(url: URL): Record<string, string> {
  const key = process.env.SITE_SERVER_KEY?.trim();
  const toApi = key && url.host === cmsBaseUrl()?.host;
  return { Accept: "application/json", ...(toApi ? { "X-Site-Key": key } : {}) };
}

/** A CMS request that failed while `next start` refreshed a page. Thrown, not
 *  returned: Next then keeps the page's last good version (§133). */
export class CmsUnavailable extends Error {
  override name = "CmsUnavailable";
}

function fail(path: string, reason: string): null {
  report({ t: "doc", path, ok: false, reason });
  if (liveRuntime()) {
    runtimeFailure(path, reason);
    throw new CmsUnavailable(`[cms] ${path}: ${reason}`);
  }
  if (strictBuild()) {
    throw new Error(
      `[cms] FETCH FAILED — ${path}: ${reason}. ` +
        `CMS_API_URL is set, so this is a LIVE build, ` +
        `and a LIVE build does not ship pages that silently fell back to fixtures. ` +
        `Retry, or check the CMS. To build without the CMS on purpose, unset CMS_API_URL.`,
    );
  }
  const message = `[cms] ${path}: ${reason}`;
  if (process.env.CMS_REQUIRED === "true") throw new Error(message);
  console.warn(message);
  return null;
}

/** GET a URL and return status + body text. Deliberately not `fetch`: Next
 *  patches the global fetch, and during `next build` it writes every GET
 *  response to .next/cache/fetch-cache with a one-year lifetime and serves it
 *  back to the next build — measured: a hand-edited cache entry reached the
 *  built page with no request made. CI restores .next/cache between deploys, so
 *  CMS edits never shipped (§84). `cache: "no-store"` avoids that but makes the
 *  route dynamic. A plain Node request is invisible to Next's implicit fetch
 *  cache; what is cached, and for how long, is decided once, in cmsCached
 *  below, under a key no earlier build shares (§133). */
function get(url: URL, timeoutMs = CMS_TIMEOUT_MS): Promise<{ status: number; body: string; retryAfter?: string }> {
  const request = url.protocol === "http:" ? httpRequest : httpsRequest;
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        headers: cmsHeaders(url),
        signal: AbortSignal.timeout(timeoutMs),
      },
      (res) => {
        res.setEncoding("utf8");
        let body = "";
        res.on("data", (chunk: string) => (body += chunk));
        const retryAfter = res.headers["retry-after"];
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body, ...(retryAfter ? { retryAfter } : {}) }));
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end();
  });
}

// ── A LIVE server goes easy on a CMS that is not answering (STAGE-0-NOTES §198)
// On 16 Dec 2026 the CMS slowed down during an hour of saves, and every page
// being refreshed kept asking it for the same documents, 10s at a time, so it
// never caught up. On a LIVE server only (a build must ask until it has every
// answer):
// - pages refreshing together share one request per URL. Only a request sent in
//   the last SHARE_MS is shared: an older one may have been answered before the
//   save this page is refreshing for, and would be stored as the new content;
// - after REST_AFTER timeouts in a row this process asks nothing for REST_MS,
//   and the pages keep their stored copies. Then one more timeout rests again.
const SHARE_MS = 2000;
const REST_AFTER = 3;
const REST_MS = 30_000;
const sent = new Map<string, { at: number; answer: Promise<unknown> }>();
let timeouts = 0;
let restUntil = 0;

function shared<R>(url: string, send: () => Promise<R>): Promise<R> {
  if (!liveRuntime()) return send();
  const recent = sent.get(url);
  if (recent && Date.now() - recent.at < SHARE_MS) return recent.answer as Promise<R>;
  const entry = { at: Date.now(), answer: send() };
  sent.set(url, entry);
  const forget = () => {
    if (sent.get(url) === entry) sent.delete(url);
  };
  entry.answer.then(forget, forget);
  return entry.answer;
}

async function getUnlessResting(url: URL): ReturnType<typeof get> {
  if (!liveRuntime()) return get(url);
  // Asked here, inside the limiter's slot, so a queue built up before the rest
  // empties at once instead of being sent.
  if (Date.now() < restUntil) throw new Error("not asked, the CMS stopped answering less than 30s ago");
  try {
    const res = await get(url);
    timeouts = 0;
    return res;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError" && ++timeouts >= REST_AFTER) {
      timeouts = REST_AFTER - 1;
      restUntil = Date.now() + REST_MS;
    }
    throw err;
  }
}

// ── One limiter, 429s waited out, transient failures retried ─────────────────
// The per-worker memo below still leaves a build over the API's 100 requests a
// minute once a page reads records one request each (the programme pages'
// disciplines, STAGE-0-NOTES §70): measured 72 fetches and five HTTP 429s, and a
// LIVE build fails on the first. So during a build every CMS request — every
// document and list here, and media.ts's HEADs — takes one of MAX_IN_FLIGHT
// slots per worker, and a 429 is waited out (Retry-After, else 2s, 4s, 8s…) up
// to MAX_ATTEMPTS. When attempts run out the fetch fails like any other, and a
// LIVE build still stops (§65). `next dev` and FIXTURE builds neither queue nor
// wait: dev never retries, and FIXTURE never fetches.
//
// `next start` (§133) shares the limiter — every CMS entry of a build goes
// stale at the same moment, and one visit can refresh a page's dozens — but
// never waits out a 429 and retries a transient failure once, after 1s: a
// visitor may be waiting on that render, and a failed refresh costs nothing,
// since the page keeps its last good version and the next visit tries again.
//
// A timeout, a dropped connection or a 502/503/504 is transient too (§84): five
// requests sent together after a 60s Retry-After were held past 10s, and each
// answered in under a second when asked again — yet one such hang failed the
// build, and a failed deploy leaves production on the build before. It gets
// TRANSIENT_ATTEMPTS, backing off 2s then 4s with jitter so retries that failed
// together do not return together. Only a success is cached (build-cache.ts),
// and the last failure still ends a LIVE build.
const MAX_IN_FLIGHT = 4;
/** On a LIVE server the renders after a save wait on their documents (the
 *  edited page's with its visitor waiting, the rest in the background, §210),
 *  and the Faculty page reads about 45 documents: 14.5s at four at a time,
 *  measured on production. The API's limit is 1000 a minute since December 2026. */
const RUNTIME_MAX_IN_FLIGHT = 12;
const MAX_ATTEMPTS = 5;
const TRANSIENT_ATTEMPTS = 3;
const TRANSIENT_BACKOFF_MS = 2000;
const TRANSIENT_STATUS = new Set([502, 503, 504]);
const RUNTIME_BACKOFF_MS = 1000;
let inFlight = 0;
const waiting: Array<() => void> = [];

/** Runs `task` in one of this process's CMS request slots during a build or on
 *  a LIVE server; runs it straight away under `next dev`. A freed slot passes
 *  directly to the next waiter, so a newcomer cannot slip in between and push
 *  past the limit. */
export async function withCmsSlot<T>(task: () => Promise<T>): Promise<T> {
  if (!IS_BUILD && !liveRuntime()) return task();
  if (inFlight < (IS_BUILD ? MAX_IN_FLIGHT : RUNTIME_MAX_IN_FLIGHT)) inFlight++;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else inFlight--;
  }
}

/** Retry-After as milliseconds: delta-seconds or an HTTP date. */
function retryAfterMs(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - Date.now());
}

/** A request that failed in a way worth repeating, after its last attempt. */
export class TransientFailure extends Error {
  override name = "TransientFailure";
}

/** Why an attempt is worth repeating, or null when its outcome is the answer. */
function transientReason(outcome: { status: number } | Error): string | null {
  if (!(outcome instanceof Error))
    return TRANSIENT_STATUS.has(outcome.status) ? `HTTP ${outcome.status}` : null;
  const code = (outcome as NodeJS.ErrnoException).code;
  if (outcome.name === "AbortError" || code === "ETIMEDOUT")
    return `no response in ${CMS_TIMEOUT_MS / 1000}s`;
  if (code === "ECONNRESET" || code === "EPIPE") return `connection reset (${code})`;
  return null;
}

/** A CMS request with 429s waited out and transient failures retried during a
 *  build — documents here, media HEADs in media.ts. Run it inside withCmsSlot:
 *  the slot is held through every wait, since releasing it would let the queue
 *  fire straight back into the limit. Returns the last response, with how many
 *  attempts and ms it took; throws TransientFailure when the last of
 *  TRANSIENT_ATTEMPTS fails too. On a LIVE server one retry of a transient
 *  failure and no 429 wait; under `next dev` one attempt. */
export async function retrying<T extends { status: number; retryAfter?: string }>(
  request: () => Promise<T>,
  path: string,
): Promise<T & { attempt: number; waited: number }> {
  let waited = 0;
  let limited = 0;
  let transient = 0;
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    let outcome: T | Error;
    try {
      outcome = await request();
    } catch (err) {
      outcome = err instanceof Error ? err : new Error(String(err));
    }
    const ms = Date.now() - started;
    const reason = transientReason(outcome);
    if (!IS_BUILD) {
      if (reason && attempt === 1 && liveRuntime()) {
        waited += RUNTIME_BACKOFF_MS;
        await new Promise((resolve) => setTimeout(resolve, RUNTIME_BACKOFF_MS));
        continue;
      }
      if (outcome instanceof Error) throw outcome;
      return { ...outcome, attempt, waited };
    }
    if (reason) {
      transient++;
      if (transient >= TRANSIENT_ATTEMPTS) {
        report({ t: "transient-failed", path, reason, attempts: transient });
        throw new TransientFailure(`${reason}, ${transient} attempts`);
      }
      const wait = Math.round(TRANSIENT_BACKOFF_MS * 2 ** (transient - 1) * (0.5 + Math.random()));
      report({ t: "transient", path, reason, attempt: transient, waitedMs: wait });
      waited += wait;
      await new Promise((resolve) => setTimeout(resolve, wait));
      continue;
    }
    if (outcome instanceof Error) throw outcome;
    if (outcome.status === 429 && ++limited < MAX_ATTEMPTS) {
      const wait = retryAfterMs(outcome.retryAfter) ?? 2000 * 2 ** (limited - 1);
      report({ t: "retry", path, attempt: limited, waitedMs: wait });
      waited += wait;
      await new Promise((resolve) => setTimeout(resolve, wait));
      continue;
    }
    // The answering attempt's own time, waits excluded: the build summary's
    // slowest URLs. Reported by the process that fetched, once per URL.
    report({ t: "timing", path, ms, attempts: attempt });
    return { ...outcome, attempt, waited };
  }
}

// ── The tagged cache (STAGE-0-NOTES §133) ────────────────────────────────────
// In a LIVE build and on the server that serves it, a CMS response is stored
// under the build's own key with its tags (cms-tags.ts) and a revalidate time.
// A page's cached copy takes the tags and the shortest revalidate of what it
// read, so it refreshes when a tag it used is revalidated, or a visit comes
// after CMS_REVALIDATE_SECONDS (measured in the §133 spike: the routes report
// that revalidate, and the prerendered .meta files carry the tags).
//
// Only what the CMS sent is stored, parsed and checked against its guard, so a
// response that breaks the contract is never kept. Never anything built from
// it: cms-only.ts and the static markers find fixture content by object
// identity (§127), and a value read back from the cache is a copy.
//
// NID_CMS_CACHE_KEY is new for every build (scripts/with-cms-cache.mjs) and
// inlined by next.config.ts, so the server reads the entries its build wrote
// and no entry an earlier build stored is ever read again (§84's leak).
const CACHE_KEY = process.env.NID_CMS_CACHE_KEY || "unkeyed";
let isrReported = false;

/** `load` through the tagged cache when it is on; straight through otherwise
 *  (`next dev`, FIXTURE, CMS_REVALIDATE_SECONDS=off).
 *
 *  Make this call in every render that needs the value. A per-process memo
 *  belongs INSIDE `load`, never around this call: a build worker renders many
 *  pages, and a page that got its value from a memo instead of from here
 *  records neither the tags nor the revalidate time, so it is never refreshed.
 *
 *  `atLeast`: a longer time to stay fresh, for an entry that the webhook keeps
 *  right and that is expensive to refresh (the published index).
 *
 *  Nested inside another cmsCached `load`, Next skips the inner read and the
 *  inner tags do not reach the outer entry (measured, §133): the published
 *  index relies on it. */
export function cmsCached<T>(key: string[], tags: string[], load: () => Promise<T>, atLeast = 0): Promise<T> {
  const seconds = cmsRevalidateSeconds();
  if (!isrReported) {
    isrReported = true;
    report({ t: "isr", seconds: cmsCacheOn() ? seconds : null });
  }
  if (!cmsCacheOn() || seconds === null) return load();
  return unstable_cache(load, ["cms", CACHE_KEY, ...key], {
    tags: [CMS_TAG, ...tags.filter((tag) => tag !== CMS_TAG)],
    revalidate: Math.max(seconds, atLeast),
  })();
}

/** Marks this render as the page of the CMS document `slug`: it reads that
 *  document's marker (cms-tags.ts, nowTag), so the webhook can make exactly
 *  this page render again on its next load after the document is edited
 *  (STAGE-0-NOTES §210). Call it from the loader of the page that renders the
 *  document as its own, in every render, as cmsCached; never for a document the
 *  page only reads. */
export async function markOwnDocument(slug: string | undefined): Promise<void> {
  const seconds = cmsRevalidateSeconds();
  if (!slug || !cmsCacheOn() || seconds === null) return;
  await unstable_cache(async () => 1, ["cms-now", CACHE_KEY, slug], { tags: [nowTag(slug)], revalidate: seconds })();
}

// The per-process memo, inside the cache. generateMetadata and the page both
// ask for the same document, and a build must make one request per path, not
// one per caller — the API allows 100 requests a minute per IP. React's cache()
// lasts ONE render, though, so on its own every page re-fetched the chrome:
// measured 24 requests each for site-config, contact-details, collaborations
// and home?locale=en (now ?lang=en, §135), 125 in one build, and the requests
// past the limit timed out. During a build the result is also kept per worker
// process for the whole build (a build is a fresh process). On a server the
// cache above is the memory; `next dev` keeps only the per-render cache, so
// edits still show.
const buildMemo = new Map<string, Promise<unknown>>();

function memoised<R>(key: string, load: () => Promise<R>): Promise<R> {
  if (!IS_BUILD) return load();
  let pending = buildMemo.get(key) as Promise<R> | undefined;
  if (!pending) {
    pending = load();
    buildMemo.set(key, pending);
  }
  return pending;
}

/** GET a CMS path in the render's language (lang.ts). `lang` names it
 *  explicitly, for a request whose language is not the page's, or one made
 *  outside a render. The language is added here, so it is in the URL, the
 *  cache key and the build cache's key; tagsFor() ignores it, so one webhook
 *  refreshes both languages (§136).
 *
 *  `extraTags`: tags beyond what the path names, for a record whose loader
 *  draws other records' cards from it (cardsTag, STAGE-0-NOTES §191). Every
 *  request for that path must pass the same ones: Next checks an entry against
 *  the tags of the call reading it, not those it was stored with. So such a
 *  record has one loader function that all its readers share, and the array is
 *  a module constant (cache() below compares arguments by identity). */
export async function cmsFetch<T>(
  path: `/${string}`,
  guard: (v: unknown) => v is T,
  lang?: string,
  extraTags: readonly string[] = NO_TAGS,
): Promise<T | null> {
  return fetchCached(withLang(path, await cmsLang(lang)), guard, extraTags);
}

const NO_TAGS: readonly string[] = [];

// cache() keyed by the path WITH its language: one render can ask for the same
// document in two (a Hindi page's own document, and the English published index).
const fetchCached = cache(async function fetchCached<T>(
  path: `/${string}`,
  guard: (v: unknown) => v is T,
  extraTags: readonly string[],
): Promise<T | null> {
  return cmsCached(["doc", path], [...tagsFor(path), ...extraTags], () => memoised(path, () => fetchDocument(path, guard)));
});

/** A page document's 404, which is an answer and not a failure: the backend
 *  serves a document only while it is published, not deleted and not expired
 *  (PublicPageService.getBySlug), so 404 means "not published" (STAGE-0-NOTES
 *  §127). Cached like a document, under the document's tag: publishing it
 *  again revalidates the tag, and the page comes back (§133). */
export const NOT_PUBLISHED = "not-published" as const;

/** cmsFetch for a CMS-owned PAGE document (published.ts): a 404 returns
 *  NOT_PUBLISHED instead of failing the build. Everything else fails exactly as
 *  cmsFetch does. List endpoints, the chrome and the records a list names stay
 *  on cmsFetch: a 404 there means the CMS contradicts itself. */
export async function cmsFetchPage<T>(
  path: `/${string}`,
  guard: (v: unknown) => v is T,
  lang?: string,
): Promise<T | typeof NOT_PUBLISHED | null> {
  return fetchPageCached(withLang(path, await cmsLang(lang)), guard);
}

const fetchPageCached = cache(async function fetchPageCached<T>(
  path: `/${string}`,
  guard: (v: unknown) => v is T,
): Promise<T | typeof NOT_PUBLISHED | null> {
  return cmsCached(["page", path], [...tagsFor(path), PAGES_TAG], () =>
    memoised(`page:${path}`, () => fetchDocument(path, guard, true)),
  );
});

/** One uncached GET for a visitor's request (site search, src/lib/content/
 *  search.ts): no tagged cache, no build memo, no slot or retry, since a
 *  visitor is waiting and the next keystroke asks again. Null without a CMS
 *  (FIXTURE). Rejects on a network error or after `timeoutMs`. */
export async function cmsGetNow(path: `/${string}`, timeoutMs: number): Promise<{ status: number; body: string } | null> {
  const base = cmsBaseUrl();
  if (!base) return null;
  return get(new URL(`${base.href.replace(/\/$/, "")}${path}`), timeoutMs);
}

/** Sections and STRUCTURED items in a response, for the build summary. */
function counts(body: unknown) {
  if (typeof body !== "object" || body === null) return {};
  const b = body as { sections?: Array<{ items?: unknown[] | null }>; items?: unknown[] };
  if (Array.isArray(b.sections)) {
    return {
      sections: b.sections.length,
      items: b.sections.reduce((n, s) => n + (Array.isArray(s.items) ? s.items.length : 0), 0),
    };
  }
  return Array.isArray(b.items) ? { items: b.items.length } : {};
}

async function fetchDocument<T>(path: `/${string}`, guard: (v: unknown) => v is T): Promise<T | null>;
async function fetchDocument<T>(
  path: `/${string}`,
  guard: (v: unknown) => v is T,
  notFoundIsAnswer: true,
): Promise<T | typeof NOT_PUBLISHED | null>;
async function fetchDocument<T>(
  path: `/${string}`,
  guard: (v: unknown) => v is T,
  notFoundIsAnswer = false,
): Promise<T | typeof NOT_PUBLISHED | null> {
  const base = cmsBaseUrl();
  if (!base) return null;

  const url = new URL(`${base.href.replace(/\/$/, "")}${path}`);
  // One fetch per URL for the whole build (build-cache.ts); the slot and the
  // 429 retry belong to the process that fetches, not to those that wait.
  let res: { status: number; body: string; attempt?: number; waited?: number };
  try {
    res = await shared(url.href, () =>
      onceAcrossBuild(`GET ${url.href}`, () => withCmsSlot(() => retrying(() => getUnlessResting(url), path))),
    );
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return fail(path, `no response in ${CMS_TIMEOUT_MS / 1000}s`);
    }
    return fail(path, err instanceof Error ? err.message : String(err));
  }
  if (res.status === 429 && (res.attempt ?? 1) > 1) {
    return fail(path, `HTTP 429 after ${res.attempt} attempts, ${(res.waited ?? 0) / 1000}s waited (${url.href})`);
  }
  if (res.status === 404 && notFoundIsAnswer) {
    report({ t: "doc", path, ok: true, notPublished: true });
    return NOT_PUBLISHED;
  }
  if (res.status < 200 || res.status >= 300) return fail(path, `HTTP ${res.status}`);

  let body: unknown;
  try {
    body = JSON.parse(res.body);
  } catch {
    return fail(path, "response is not JSON");
  }
  if (!guard(body)) return fail(path, "response does not match the expected shape");
  report({ t: "doc", path, ok: true, ...counts(body) });
  return body;
}
