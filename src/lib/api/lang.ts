// The language of a CMS request (STAGE-0-NOTES §136). Every request carries
// `lang=<locale>` (frontend-api-guide §2.10), added in one place, client.ts,
// from the locale decided here:
//
//   1. an explicit `lang` argument (the published index reads English: a page
//      is published or not in both languages at once);
//   2. a withCmsLang() scope, for code that runs outside a page render and
//      reaches the CMS through loaders (generateStaticParams);
//   3. the render's own `[locale]` root param.
//
// Never read the root param inside a cmsCached load: `next/root-params` throws
// inside unstable_cache (node_modules/next/dist/docs, next-root-params.md). The
// lookup happens in cmsFetch, before the cache, and a nested load passes its
// language explicitly.
import { AsyncLocalStorage } from "node:async_hooks";
import * as rootParams from "next/root-params";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";

export type CmsLang = (typeof routing.locales)[number];

const scope = new AsyncLocalStorage<CmsLang>();

/** Runs `fn` with every CMS request inside it in `lang`, unless a request
 *  names its own. For generateStaticParams, which runs outside a page render. */
export function withCmsLang<T>(lang: string, fn: () => T): T {
  return scope.run(checked(lang, "withCmsLang"), fn);
}

/** The language a CMS request made here is in. */
export async function cmsLang(explicit?: string): Promise<CmsLang> {
  if (explicit !== undefined) return checked(explicit, "an explicit lang");
  const scoped = scope.getStore();
  if (scoped) return scoped;
  let param: string | undefined;
  try {
    param = await rootParams.locale();
  } catch (err) {
    throw new Error(
      "[cms] a CMS request outside a page render, with no language. Pass the locale " +
        "explicitly (cmsFetch's lang, or withCmsLang(locale, …) around the caller).",
      { cause: err },
    );
  }
  return checked(param, "the [locale] root param");
}

/** `path` with `lang` added. A path that already names a language is a bug:
 *  the language is decided here, once. */
export function withLang(path: `/${string}`, lang: CmsLang): `/${string}` {
  if (/[?&]lang=/.test(path)) throw new Error(`[cms] ${path}: the language is added by client.ts, not by the caller`);
  return `${path}${path.includes("?") ? "&" : "?"}lang=${lang}`;
}

function checked(value: string | undefined, source: string): CmsLang {
  if (hasLocale(routing.locales, value)) return value;
  throw new Error(`[cms] ${source} is ${JSON.stringify(value)}, not one of ${routing.locales.join(", ")}`);
}

/** A CMS document's `hasTranslation`, to spread into a loader's result (§136);
 *  nothing without a document (FIXTURE, a fixture-only page), so those results
 *  are unchanged. */
export function hasTranslationOf(doc: { hasTranslation?: boolean } | null | undefined): { hasTranslation?: boolean } {
  return typeof doc?.hasTranslation === "boolean" ? { hasTranslation: doc.hasTranslation } : {};
}
