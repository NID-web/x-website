import type { CSSProperties } from "react";
import clsx from "clsx";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { GridItem } from "@/components/layout/GridItem";
import { Spacer } from "@/components/spine/Spacer";
import { Overline } from "@/components/home/parts";
import { Icon } from "@/components/spine/Icon";
import { SiteLink } from "@/components/spine/SiteLink";
import { type FooterLink } from "@/lib/footer-content";
import { getSiteChrome } from "@/lib/content/getSiteChrome";
import { staticMark } from "@/lib/static-markers";

/**
 * The site footer: one <footer> that is a subgrid row of the page's PageGrid,
 * a sibling of <Main>, never inside it — a footer nested in <main> is not the
 * page's contentinfo landmark (STAGE-0-NOTES §107). Its four blocks keep the
 * page's column tracks.
 */
// CMS labels arrive under synthetic `api.footer.*` keys (getSiteChrome) and are
// resolved before next-intl sees them, so every row here still renders a key
// whether it came from the API or messages/en.json.
type Translate = (key: string) => string;

function LinkColumn({
  links,
  t,
  weight = "heavy",
}: {
  links: FooterLink[];
  t: Translate;
  weight?: "heavy" | "medium";
}) {
  return (
    <ul className="flex flex-col">
      {links.map((link) => (
        <li key={link.labelKey}>
          <SiteLink
            href={link.href}
            // Young Designers is another site: a new tab, as in the menu (§192).
            external={link.external}
            // Sitemap run-ahead, like the menu: shown, never prefetched.
            prefetch={false}
            className={clsx(
              "block border-b-2 border-border-subtle py-3 font-primary text-text-secondary no-underline transition-colors hover:border-border-default",
              weight === "medium" ? "text-h6-medium" : "text-h6",
            )}
          >
            {t(link.labelKey)}
          </SiteLink>
        </li>
      ))}
    </ul>
  );
}

export async function Footer({
  collaborations = "column",
}: {
  /** Display format for collaboration logos: "column" (default for editorial) or "row" (Home). */
  collaborations?: "row" | "column";
} = {}) {
  const [raw, { footer, copy, staticSlots: slots }] = await Promise.all([
    getTranslations("Footer"),
    getLocale().then(getSiteChrome),
  ]);
  const t: Translate = (key) => copy[key] ?? raw(key);
  const fullRow = collaborations === "row";
  // The spacer row above the footer (§163) is outside the <footer>: it is
  // layout, not part of the contentinfo landmark. It is the tall one, so the
  // page visibly ends here (§204).
  return (
    <>
      <Spacer size="pageEnd" />
      <GridItem span={4} subgrid as="footer">
        {/* Two link landmarks in the same footer need distinguishing names, or a
            screen reader offers "navigation" twice with nothing to choose by. */}
        <GridItem span={1} as="nav" aria-label={t("primaryNav")} {...staticMark(slots["footer.primary"])}>
          <LinkColumn links={footer.primaryLinks} t={t} />
        </GridItem>

        <GridItem span={1} as="nav" aria-label={t("secondaryNav")} {...staticMark(slots["footer.secondary"])}>
          <LinkColumn links={footer.secondaryLinks} t={t} weight="medium" />
        </GridItem>

        {/* A unit the CMS sends empty is not drawn, heading and all (§127); the
            cells stay, so the columns do not move. */}
        <GridItem span={1}>
          {/* Two conditions, not one fragment: a fragment nests the RSC payload
              one level deeper even when both render. */}
          {footer.contacts.length > 0 && (
            <Overline withRule={false} dark={true}>
              {t(footer.contactOverlineKey)}
            </Overline>
          )}
          {footer.contacts.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2" {...staticMark(slots["footer.contacts"])}>
              {/* By position: the CMS can repeat a contact; never reordered here. */}
              {footer.contacts.map((contact, i) => (
                <li key={i}>
                  <a
                    href={contact.href}
                    className="font-primary text-micro text-text-secondary no-underline transition-colors hover:text-accent-primary"
                  >
                    {contact.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {footer.social.length > 0 && (
            <ul className="mt-6 flex items-center gap-4" {...staticMark(slots["footer.social"])}>
              {footer.social.map((social) => (
                <li key={social.platform}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-text-primary transition-colors hover:text-accent-primary"
                  >
                    <Icon name={social.platform} className="size-icon-sm" />
                    <span className="sr-only">{social.platform}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </GridItem>

        <GridItem span={fullRow ? "full-then-1" : "full-at-laptop"} {...staticMark(slots["footer.collaborations"])}>
          {footer.collaborations.length > 0 && (
            <div
              className={clsx(
                "grid grid-cols-4 gap-4",
                fullRow
                  ? "tablet:grid-cols-6 laptop:grid-cols-4"
                  : "laptop:grid-cols-6 desktop:grid-cols-4",
              )}
            >
              <h2 className="col-span-full font-primary text-overline uppercase text-text-tertiary">
                {t(footer.collaborationsOverlineKey)}
              </h2>
              {/* By position: names come from the CMS; never reordered here. */}
              {footer.collaborations.map((partner, i) => (
                <span
                  key={i}
                  className="flex items-center justify-center rounded-card p-2 dark:bg-surface-inverse"
                >
                  <Image
                    src={partner.logo.file}
                    alt={partner.name}
                    width={partner.logo.width}
                    height={partner.logo.height}
                    unoptimized={partner.logo.file.endsWith(".svg")}
                    style={{ "--nid-logo-max-h": `${partner.height}px` } as CSSProperties}
                    className="h-auto max-h-(--nid-logo-max-h) w-auto max-w-full object-contain"
                  />
                </span>
              ))}
            </div>
          )}
        </GridItem>
      </GridItem>
    </>
  );
}
