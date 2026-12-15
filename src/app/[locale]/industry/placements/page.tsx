// Placements, under Industry Connect, on the secondary template (STAGE-0-NOTES §181).
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/industry/placements";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function PlacementsPage() {
  // No /industry landing (sitemap.json §10 has none built): the back link
  // follows the visitor, else goes Home; no band.
  // The CMS hero has no alt text and is refused, so the page closes up
  // rather than drawing an empty box.
  return <SecondaryTemplate path={PATH} backFallback="/" heroPlaceholder={false} />;
}
