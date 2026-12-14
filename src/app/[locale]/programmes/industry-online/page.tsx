// Industry & Online Programmes (I&OP) — a Programmes child on the secondary
// template (STAGE-0-NOTES §123), CMS-owned since §158.
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/programmes/industry-online";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function IndustryOnlineProgrammesPage() {
  // The back link follows the visitor, else goes to Programmes. No hero box: the
  // document sends no hero, and the page closes up as Integrated Masters' does
  // (§142, §158).
  return <SecondaryTemplate path={PATH} backFallback="/programmes" heroPlaceholder={false} />;
}
