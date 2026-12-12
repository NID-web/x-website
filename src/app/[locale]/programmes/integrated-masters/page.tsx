// Integrated Masters Programmes — B.Des's successor, on B.Des's secondary template
// setup (STAGE-0-NOTES §70, §142).
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/programmes/integrated-masters";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function IntegratedMastersPage() {
  // The back link follows the visitor, else goes to Programmes; no hero, no box.
  return (
    <SecondaryTemplate path={PATH} backFallback="/programmes" heroPlaceholder={false} filledLinks="section-integrated-masters-apply" />
  );
}
