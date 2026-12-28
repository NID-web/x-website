import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { PAGE_TIMEOUT_S, onceAcrossBuild } from "./src/lib/api/build-cache";
import { cmsRevalidateSeconds } from "./src/lib/api/build-mode";
import { routing } from "./src/i18n/routing";
import { academicsRedirects } from "./src/lib/legacy-redirects";
import { offSiteRedirects } from "./src/lib/external-sites";

const withNextIntl = createNextIntlPlugin();

// The CMS media hosts. next/image throws at render on a remote host it was not
// told about, so this list and the allowlist in src/lib/api/media.ts must agree
// exactly — they do, because this is the only place either is worked out: the
// hosts derived here are injected as CMS_MEDIA_HOSTS and media.ts reads them back.
//
// They are DERIVED FROM THE RESPONSE rather than configured. The API and its
// files need not share an origin (a local backend answered on :3000 and served
// its media from :8080; the deployed one uses one host for both), and no env
// var the site owner maintains can know that — the document does. So the config probes the home document once and collects
// the distinct hosts of the media URLs inside it. A probe that fails costs
// nothing but reach: the list narrows to the CMS_API_URL host, those images are
// rejected with a `[cms]` reason, and the page falls back to its static assets.
const cmsUrl = process.env.CMS_API_URL?.trim()
  ? new URL(process.env.CMS_API_URL.trim().replace(/\/+$/, ""))
  : null;

const MEDIA_URL = /"url"\s*:\s*"(https?:\/\/[^"]+)"/g;

async function deriveMediaHosts(): Promise<string[]> {
  if (!cmsUrl) return [];
  const hosts = new Set<string>([cmsUrl.host]);
  try {
    // The config loads in the build's main process and again in its workers;
    // the build cache (STAGE-0-NOTES §71) makes that one request per build.
    const probe = `${cmsUrl.href.replace(/\/$/, "")}/public/content/home`;
    const res = await onceAcrossBuild(`GET ${probe}`, async () => {
      const siteKey = process.env.SITE_SERVER_KEY?.trim();
      const r = await fetch(probe, {
        // The rate-limit exemption, as on every request to the API (client.ts, cmsHeaders).
        ...(siteKey ? { headers: { "X-Site-Key": siteKey } } : {}),
        signal: AbortSignal.timeout(10_000),
        // This one request is the config's own, not a page's: it must not land in
        // Next's build-time fetch cache and be served back to the next build.
        cache: "no-store",
      });
      return { status: r.status, body: await r.text() };
    });
    if (res.status >= 200 && res.status < 300) {
      const body = res.body;
      for (const match of body.matchAll(MEDIA_URL)) {
        const url = match[1];
        if (!url) continue;
        try {
          hosts.add(new URL(url).host);
        } catch {
          // a malformed url in the document is the document's problem
        }
      }
    }
  } catch {
    console.warn(`[cms] media hosts: no response from ${cmsUrl.host}, allowing it alone`);
  }
  return [...hosts];
}

const isLoopback = (host: string) =>
  host.startsWith("localhost") || host.startsWith("127.") || host.startsWith("[::1]");

// pathname is "/**", not "/media/**": the files sit at /home/..., /logos/... and
// the server root, and a narrower pattern silently rejects most of them.
function remotePatternsFor(mediaHosts: string[]) {
  return mediaHosts.map((host) => {
    const url = new URL(`//${host}`, cmsUrl?.href ?? "http://x");
    return {
      protocol: (isLoopback(host)
        ? "http"
        : (cmsUrl?.protocol.replace(":", "") ?? "https")) as "http" | "https",
      hostname: url.hostname,
      ...(url.port ? { port: url.port } : {}),
      pathname: "/**",
    };
  });
}

// The build's mode, decided once, before anything renders (src/lib/api/build-mode.ts
// has the three outcomes). FIXTURE is legitimate and deliberate — screenshots,
// offline work — so it gets a banner nobody can miss rather than one line among
// hundreds; on a deploy that must ship the CMS it is refused before a page is built.
function announceMode(phase: string) {
  if (phase !== PHASE_PRODUCTION_BUILD || process.env.NID_CMS_MODE_ANNOUNCED) return;
  process.env.NID_CMS_MODE_ANNOUNCED = "1";
  const required = process.env.CMS_REQUIRED === "true" || process.env.VERCEL_ENV === "production";
  if (!cmsUrl) {
    if (required) {
      const why = process.env.VERCEL_ENV === "production" ? "VERCEL_ENV=production" : "CMS_REQUIRED=true";
      throw new Error(
        `[cms] BUILD REFUSED — CMS_API_URL is not set, and this build requires the CMS (${why}). ` +
          `Without it every page is a fixture: no CMS copy, 2 of the news articles, most news ` +
          `links withheld. Set CMS_API_URL in the environment for this deploy (Vercel: Project ` +
          `Settings → Environment Variables → Production).`,
      );
    }
    const rule = "=".repeat(78);
    console.warn(
      [
        rule,
        "  FIXTURE BUILD — CMS_API_URL is not set.",
        "  Every page is its fixture: no CMS content, 2 article routes, news links withheld.",
        "  Right for screenshots and offline work. NOT a build to deploy.",
        rule,
      ].join("\n"),
    );
    return;
  }
  // STAGE-0-NOTES §133: a LIVE build is refreshed from the CMS after it ships,
  // through a cache whose keys carry a per-build key (scripts/with-cms-cache.mjs).
  // Without the key a build could read what an earlier one stored, the leak
  // that kept CMS edits off the site before (§84), so a LIVE build refuses to
  // run without it. cmsRevalidateSeconds() throws on a malformed value here,
  // before a page is built.
  const seconds = cmsRevalidateSeconds();
  if (seconds !== null && !process.env.NID_CMS_CACHE_KEY?.trim()) {
    throw new Error(
      `[cms] BUILD REFUSED — NID_CMS_CACHE_KEY is not set. A LIVE build runs through ` +
        `scripts/with-cms-cache.mjs (npm run build), which gives each build its own cache key. ` +
        `Run npm run build, not next build.`,
    );
  }
  console.info(
    `[cms] LIVE build — ${cmsUrl.host}${required ? " (CMS required)" : ""} · ` +
      (seconds === null
        ? "refresh OFF (CMS_REVALIDATE_SECONDS=off): every page static until the next build"
        : `pages refresh from the CMS every ${seconds}s, and on the CMS webhook`),
  );
}

// nid.edu's old Academics URLs, KMC's among them (src/lib/legacy-redirects.ts,
// §105, §125), and this site's old Young Designers page, which is the
// microsite's now (src/lib/external-sites.ts, §192). /kmc is a page here since
// 4 Dec 2026; the 307s that sent it to nid.edu went with §85 (§125). /events is
// not a route at all, and event articles live at /about/news-events/[slug].
const REDIRECTS = [
  ...academicsRedirects(routing.locales, routing.defaultLocale),
  ...offSiteRedirects(routing.locales),
];

// An async default export rather than a top-level `await`: Next loads
// next.config.ts through require() on some of its own paths, and a
// module-level await makes that throw ("require() cannot be used on an ESM
// graph with top-level await") before the build starts.
export default async function config(phase: string): Promise<NextConfig> {
  announceMode(phase);
  const mediaHosts = await deriveMediaHosts();
  const remotePatterns = remotePatternsFor(mediaHosts);
  // Next 16 blocks image optimisation for local IPs by default and answers
  // 400 "url parameter is not allowed" — which looks exactly like a missing
  // remotePattern but is not (next/image docs, Local IP Restriction). Turned on
  // ONLY while a derived media host is loopback, so it can never be in force
  // against a deployed CMS.
  const dangerouslyAllowLocalIP = mediaHosts.some(isLoopback);

  // Opt-in, local only (DEVELOPER-MANUAL troubleshooting): on a network with
  // DNS64/NAT64 the CMS host resolves to 64:ff9b::…, which /_next/image refuses
  // as a private address, so every CMS image fails and HideOnImageError hides
  // the hero. Unoptimized images are fetched by the browser straight from the
  // CMS instead. Never set on Vercel: it turns resizing off for every image.
  // Not dangerouslyAllowLocalIP, which would open the optimizer to any private
  // address rather than skip it.
  const unoptimized = process.env.NEXT_IMAGE_UNOPTIMIZED === "1";

  return withNextIntl({
    // Inlined into the build. CMS_MEDIA_HOSTS is read back by
    // src/lib/api/media.ts (hostnames, not secrets). The other three make the
    // running server agree with the build that made it (STAGE-0-NOTES §133):
    // the CMS it refreshes from, the cache key its entries were written under,
    // and the refresh time the prerender manifest already holds. CMS_API_URL
    // is the one that matters most: read at runtime, a LIVE build started
    // without it would be FIXTURE to the server, and its next refresh would
    // replace every CMS page with its fixture. (An origin, not a secret.)
    env: {
      CMS_API_URL: process.env.CMS_API_URL?.trim() ?? "",
      CMS_MEDIA_HOSTS: mediaHosts.join(","),
      NID_CMS_CACHE_KEY: process.env.NID_CMS_CACHE_KEY?.trim() ?? "",
      CMS_REVALIDATE_SECONDS: process.env.CMS_REVALIDATE_SECONDS?.trim() ?? "",
    },
    images: { remotePatterns, dangerouslyAllowLocalIP, ...(unoptimized ? { unoptimized } : {}) },
    // STAGE-0-NOTES §70, §91: during a build the CMS rate-limits (HTTP 429,
    // Retry-After 60s) and client.ts waits it out, so a page can take minutes.
    // A page that passes this is restarted in another worker while its first
    // render runs on, and the two writes can corrupt the file (§90's guard
    // catches it). 900s, shared with build-cache.ts's lock take-over, which
    // must match it — why, and why 900, is on PAGE_TIMEOUT_S. Read by the
    // export worker in seconds (checked in next 16.3.2's export/worker.js; the
    // bundled docs omit it).
    staticPageGenerationTimeout: PAGE_TIMEOUT_S,
    redirects: async () => REDIRECTS,
  });
}
