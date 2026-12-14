"use client";

// A link that prefetches on intent only: `prefetch={false}` keeps <Link> from
// prefetching on entering the viewport (and on hover), and the pointer
// entering it or focus reaching it calls `router.prefetch` instead, once per
// link. For a page whose links would otherwise fill the prefetch queue on
// load: the faculty directory's cards (STAGE-0-NOTES §168). Every other link
// keeps <Link>'s default.
import { useRef, type ReactNode } from "react";
import { Link, useRouter } from "@/i18n/navigation";

export function IntentPrefetchLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const asked = useRef(false);
  const prefetch = () => {
    if (asked.current) return;
    asked.current = true;
    router.prefetch(href);
  };
  return (
    <Link href={href} prefetch={false} onPointerEnter={prefetch} onFocus={prefetch} className={className}>
      {children}
    </Link>
  );
}
