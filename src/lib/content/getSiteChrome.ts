// The seam for everything that is on EVERY page: the header menu and the four
// footer columns. Same discipline as getHome — per unit, with the reason in one
// `[cms] chrome:` line — but the units here are the menu, the two footer link
// columns, the contacts, the social row and the collaboration logos. A unit
// whose request arrived is the CMS's, empty included: it never falls back to
// the static modules (STAGE-0-NOTES §127). They stand in only when there was no
// request — FIXTURE, or `next dev` with a CMS that did not answer (a LIVE build
// has already failed). A link to a CMS-owned page that is not published is
// withdrawn (published.ts).
//
// Four requests at most per build, all of them shared by every page through
// cache() and cmsFetch()'s own cache(); on a server, refreshed with CHROME_TAG
// (cms-tags.ts, §133). The menu comes out of the home document
// the page already fetched rather than /public/navigation/header, which serves
// the identical tree — one request fewer for the same bytes.
//
// No NavItem carries a `path`, so every route is DERIVED from its CMS slug
// through pathOfCmsSlug() — sitemap.json's routes, never a guess from the slug.
// Without that, every child and then every section dropped, and the whole menu
// and footer fell back without a word.
//
// Labels reach the components through the same synthetic-key trick Home uses:
// Footer renders `t(link.labelKey)`, so an API label is stored under an
// `api.*` key that the page's translator resolves first. No component changes.
import { cache } from "react";
import { getLocale } from "next-intl/server";
import { logDetail, report } from "@/lib/api/build-mode";
import { cmsFetch } from "@/lib/api/client";
import {
  isContactDetails,
  isContentItems,
  isPublicContentResponse,
  isSiteConfig,
  type NavItem,
} from "@/lib/api/types";
import { toMediaAsset } from "@/lib/api/media";
import { hasNoPage } from "@/lib/content/links";
import { pathOfCmsSlug } from "@/lib/content/pages";
import { externalOfCmsSlug } from "@/lib/external-sites";
import { MENU_SECTIONS, type NavSection } from "@/lib/nav-content";
import {
  FOOTER,
  type Collaborator,
  type ContactLink,
  type FooterContent,
  type SocialLink,
  type SocialPlatform,
} from "@/lib/footer-content";
import { markStatic, staticSlotsOf, type StaticSlots } from "@/lib/static-markers";
import { publishedIndex } from "@/lib/content/published";

export interface SiteChrome {
  menu: NavSection[];
  footer: FooterContent;
  /** Resolved API labels, keyed by the synthetic `api.*` keys in `footer`. */
  copy: Record<string, string>;
  staticSlots: StaticSlots;
}

const PLATFORMS: SocialPlatform[] = ["x", "facebook", "instagram", "youtube"];

/** Rendered heights from the export's footer grid, keyed by the CMS slug. The
 *  API sends no height (correctly — it is presentation), and the marks must not
 *  be stretched to a common box, so each one keeps its own. */
const LOGO_HEIGHT: Record<string, number> = {
  "skill-india": 36,
  "india-gov-in": 32,
  "make-in-india": 30,
  "startup-india": 39,
  "ministry-of-women-and-child-development": 45,
  "khelo-india": 37,
};
const LOGO_HEIGHT_DEFAULT = 36;

/** The footer's second column. The CMS serves the footer as one flat list; the
 *  design has two, and nothing in a NavItem says which one it belongs to. Until
 *  the API grows `navigation.footerSecondary`, these slugs are the tail. */
const FOOTER_SECONDARY_SLUGS = new Set([
  "right-to-information",
  "privacy-policy",
  "terms-and-conditions",
  "sitemap",
]);

const byOrder = (a: NavItem, b: NavItem) => a.orderIndex - b.orderIndex;

type RouteOf = (item: NavItem) => { href: string; external?: true } | undefined;

/** A nav item's route; none for a page that is not published (§127) or that the
 *  site does not build (a withheld research centre, §218), so it drops like an
 *  item with no route — and says why. Built per call from this
 *  render's published index: a server regenerates pages one at a time, and a
 *  module-level copy would be the first one it ever read (§133). A record that
 *  stands for another site (Young Designers, §192) is that site's address,
 *  opened in a new tab. */
const routesExcept =
  (unpublished: ReadonlyMap<string, string>): RouteOf =>
  (item) => {
    const external = externalOfCmsSlug(item.slug);
    if (external) return { href: external, external: true };
    const route = item.path ?? pathOfCmsSlug(item.slug);
    return route && !unpublished.has(route) && !hasNoPage(route) ? { href: route } : undefined;
  };

/** A nav item with no route and no children is neither a link nor a disclosure
 *  heading — it names a page the site has no route for, so the menu drops it
 *  instead of rendering a row that goes nowhere. The menu is two levels deep,
 *  so a grandchild (About NID › Campuses › Ahmedabad) has no row to live in: it
 *  is reported, never silently flattened into its parent's list. */
function toNavSection(item: NavItem, routeOf: RouteOf, dropped: string[], deeper: string[]): NavSection | null {
  const links = [...(item.children ?? [])].sort(byOrder).flatMap((child) => {
    if (child.children?.length) deeper.push(`${item.slug}/${child.slug}(${child.children.length})`);
    const route = routeOf(child);
    if (!route) {
      dropped.push(`${item.slug}/${child.slug}`);
      return [];
    }
    return [{ label: child.label, ...route }];
  });
  const href = routeOf(item)?.href;
  if (!links.length && !href) {
    dropped.push(item.slug);
    return null;
  }
  return { id: item.slug, title: item.label, ...(href ? { href } : {}), links };
}

/** A dialable tel: href, or null. A value holding two numbers ("+91 79 2662
 *  9500 / 2662 9600", as the CMS stores it today) is not one: stripped naively
 *  it becomes tel:+917926629500/26629600, which a phone dials as garbage. */
function telHref(value: string): string | null {
  const digits = value.replace(/[\s-]/g, "");
  return /^\+?[0-9]{6,15}$/.test(digits) ? `tel:${digits}` : null;
}

// `locale` is passed to every request rather than read from the render: it is
// this cache()'s key, and getSiteChrome("en") must not return another language.
export const getSiteChrome = cache(async (locale: string): Promise<SiteChrome> => {
  const api = [
    "/public/content/home",
    "/public/site-config",
    "/public/contact-details",
    "/public/content-items",
  ] as const;

  const [home, config, contacts, collaborations, notPublished] = await Promise.all([
    cmsFetch(api[0], isPublicContentResponse, locale),
    cmsFetch(api[1], isSiteConfig, locale),
    cmsFetch(api[2], isContactDetails, locale),
    cmsFetch(
      `${api[3]}?contentType=collaboration&isFeatured=true&sort=orderIndex:asc`,
      isContentItems,
      locale,
    ),
    publishedIndex(),
  ]);
  const routeOf = routesExcept(notPublished);

  const fromApi: string[] = [];
  const fromStatic: string[] = [];
  const notes: string[] = [];
  const copy: Record<string, string> = {};

  /** A unit with nothing usable: none at all when its request arrived (§127),
   *  the static module's only when there was no request. */
  const none = (arrived: unknown, unit: string, why: string) =>
    arrived ? fromApi.push(`${unit}(none: ${why})`) : fromStatic.push(`${unit}(${why})`);

  const label = (key: string, value: string) => {
    copy[`api.footer.${key}`] = value;
    return `api.footer.${key}`;
  };

  // ── header menu: one unit, API wholesale ───────────────────────────────
  let menu = home ? [] : MENU_SECTIONS;
  const dropped: string[] = [];
  const deeper: string[] = [];
  const apiMenu = [...(home?.navigation?.header ?? [])]
    .sort(byOrder)
    .flatMap((item) => toNavSection(item, routeOf, dropped, deeper) ?? []);
  if (apiMenu.length) {
    menu = apiMenu;
    fromApi.push(`menu(${apiMenu.length} sections, paths from slugs)`);
    if (dropped.length) notes.push(`menu dropped ${dropped.join(",")} (no route in sitemap.json, no page, or not published)`);
    if (deeper.length) notes.push(`menu has no third level for ${deeper.join(",")}`);
    // The static sections are NOT merged into a CMS menu: a NavItem has no URL
    // field, so an external row (Alpavirama) could not be carried even if it
    // were. The gap is reported once in the build summary's MENU line (§85).
    const lost = MENU_SECTIONS.filter((s) => !apiMenu.some((a) => a.title === s.title));
    if (lost.length) notes.push(`menu lacks ${lost.map((s) => s.id).join(",")}`);
    report({ t: "menu", source: "cms", sections: apiMenu.length, lacks: lost.map((s) => s.id) });
  } else if (home) {
    fromApi.push("menu(none: no header navigation)");
    report({ t: "menu", source: "cms", sections: 0, lacks: MENU_SECTIONS.map((s) => s.id) });
  } else {
    fromStatic.push("menu(no home document)");
    report({ t: "menu", source: "static", sections: menu.length, lacks: [] });
  }

  // ── footer link columns: one flat API list, split on a frontend tail ────
  const footerDropped: string[] = [];
  const column = (items: NavItem[], name: string) => {
    const links = [...items].sort(byOrder).flatMap((item) => {
      const route = routeOf(item);
      if (!route) {
        footerDropped.push(item.slug);
        return [];
      }
      return [{ labelKey: label(`${name}.${item.id}`, item.label), ...route }];
    });
    return links.length ? links : null;
  };

  const flat = home?.navigation?.footer ?? [];
  const primaryLinks = column(
    flat.filter((i) => !FOOTER_SECONDARY_SLUGS.has(i.slug)),
    "primary",
  );
  const secondaryLinks = column(
    flat.filter((i) => FOOTER_SECONDARY_SLUGS.has(i.slug)),
    "secondary",
  );
  if (primaryLinks) fromApi.push("footer.primary");
  else none(home, "footer.primary", "api empty");
  if (secondaryLinks) fromApi.push("footer.secondary(split from navigation.footer)");
  else none(home, "footer.secondary", "api empty");
  if (footerDropped.length) {
    notes.push(`footer dropped ${footerDropped.join(",")} (no route in sitemap.json, no page, or not published)`);
  }

  // ── contacts: the API sends label/type/value, the href is ours ──────────
  let contactLinks: ContactLink[] | null = null;
  if (contacts?.length) {
    contactLinks = [...contacts]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .flatMap((c) => {
        const href = c.type === "EMAIL" ? `mailto:${c.value}` : telHref(c.value);
        if (!href) {
          notes.push(`contact "${c.value}" dropped (not one dialable number)`);
          return [];
        }
        return [{ label: c.value, href }];
      });
    if (contactLinks.length) fromApi.push("contacts");
    else {
      contactLinks = null;
      none(contacts, "contacts", "no usable entry");
    }
  } else {
    none(contacts, "contacts", "api empty");
  }

  // ── social: one JSON setting ───────────────────────────────────────────
  let social: SocialLink[] | null = null;
  const setting = config?.settings.find((s) => s.key === "social_links")?.value;
  const rawSocial = typeof setting === "string" ? safeJson(setting) : setting;
  if (Array.isArray(rawSocial)) {
    const unknown: string[] = [];
    social = rawSocial.flatMap((raw) => {
      const entry = raw as { platform?: unknown; href?: unknown };
      const platform = typeof entry.platform === "string" ? entry.platform.toLowerCase() : "";
      if (typeof entry.href !== "string" || !PLATFORMS.includes(platform as SocialPlatform)) {
        unknown.push(String(entry.platform));
        return [];
      }
      return [{ platform: platform as SocialPlatform, href: entry.href }];
    });
    if (unknown.length) notes.push(`social dropped ${unknown.join(",")} (no icon)`);
    if (social.length) fromApi.push("social");
    else {
      social = null;
      none(config, "social", "no usable platform");
    }
  } else {
    none(config, "social", "no social_links setting");
  }

  // ── collaboration logos ────────────────────────────────────────────────
  let partners: Collaborator[] | null = null;
  if (collaborations?.items.length) {
    const unknownSlug: string[] = [];
    partners = collaborations.items.flatMap((item) => {
      const media = toMediaAsset(item.thumbnail, { altFallback: item.title });
      if ("rejected" in media) {
        notes.push(`collaboration ${item.slug}: ${media.rejected}`);
        return [];
      }
      // next/image in the footer needs width and height: a logo the CMS has
      // not measured is dropped rather than drawn at a guessed aspect (§140).
      if (!media.asset.width || !media.asset.height) {
        notes.push(`collaboration ${item.slug}: no dimensions`);
        return [];
      }
      if (!LOGO_HEIGHT[item.slug]) unknownSlug.push(item.slug);
      return [
        {
          name: item.title,
          logo: media.asset,
          height: LOGO_HEIGHT[item.slug] ?? LOGO_HEIGHT_DEFAULT,
        },
      ];
    });
    if (unknownSlug.length) {
      notes.push(`collaborations at ${LOGO_HEIGHT_DEFAULT}px (unknown slug): ${unknownSlug.join(",")}`);
    }
    if (partners.length) fromApi.push("collaborations");
    else {
      partners = null;
      none(collaborations, "collaborations", "no usable logo");
    }
  } else {
    none(collaborations, "collaborations", "api empty");
  }

  if (home || config || contacts || collaborations) {
    logDetail(
      `[cms] chrome: api=${fromApi.join(",") || "none"} · static=${fromStatic.join(",") || "none"}` +
        (notes.length ? ` · ${notes.join("; ")}` : ""),
    );
  }

  // A unit whose request arrived is the CMS's, empty included (§127).
  const own = <T,>(arrived: unknown, value: T[] | null): T[] | null => value ?? (arrived ? [] : null);
  const footerPrimary = own(home, primaryLinks);
  const footerSecondary = own(home, secondaryLinks);
  const footerContacts = own(contacts, contactLinks);
  const footerSocial = own(config, social);
  const footerPartners = own(collaborations, partners);

  const staticSlots: StaticSlots = {};
  markStatic(staticSlots, menu === MENU_SECTIONS ? "menu" : [], "static:nav-content.ts#MENU_SECTIONS");
  markStatic(staticSlots, [...(footerPrimary ? [] : ["footer.primary"]), ...(footerSecondary ? [] : ["footer.secondary"]), ...(footerContacts ? [] : ["footer.contacts"]), ...(footerSocial ? [] : ["footer.social"]), ...(footerPartners ? [] : ["footer.collaborations"])], "static:footer-content.ts");
  return {
    staticSlots: staticSlotsOf("(site-wide)", staticSlots),
    menu,
    copy,
    footer: {
      ...FOOTER,
      ...(footerPrimary ? { primaryLinks: footerPrimary } : {}),
      ...(footerSecondary ? { secondaryLinks: footerSecondary } : {}),
      ...(footerContacts ? { contacts: footerContacts } : {}),
      ...(footerSocial ? { social: footerSocial } : {}),
      ...(footerPartners ? { collaborations: footerPartners } : {}),
    },
  };
});

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Route → the label the CMS's header and footer menus give it, for a back
 *  link's fallback (§186, §209): a menu section's own page under its title,
 *  each row under its label, then the footer's rows the header does not name.
 *  Only what the CMS sent: a menu or footer column from the static modules
 *  adds nothing, so BackNav names those routes from routeTitle, marked. */
export function routeTitlesOf(chrome: SiteChrome): Record<string, string> {
  const titles: Record<string, string> = {};
  const add = (href: string, label: string | undefined) => {
    if (label && !(href in titles)) titles[href] = label;
  };
  if (!chrome.staticSlots.menu) {
    for (const section of chrome.menu) {
      if (section.href) add(section.href, section.title);
      for (const link of section.links) if (!link.external) add(link.href, link.label);
    }
  }
  for (const link of [...chrome.footer.primaryLinks, ...chrome.footer.secondaryLinks]) {
    if (!link.external) add(link.href, chrome.copy[link.labelKey]);
  }
  return titles;
}

/** The CMS menus' name for `route` in the render's language, for a back link
 *  with no usable parent: BackNav's fallback, and the fixed links of Student
 *  Awards, the archive and a news article. Still the route's fallback, so still
 *  marked (§186, §209). */
export async function menuTitleOf(route: string): Promise<string | undefined> {
  return routeTitlesOf(await getSiteChrome(await getLocale()))[route];
}
