// Visitor / President of India — a People child on the secondary template,
// fixture-only as CTL is (STAGE-0-NOTES §124).
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/people/visitor";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function VisitorPage() {
  // The back link follows the visitor, else goes to People; no portrait was
  // supplied, so no hero and no box. The band is "More in People".
  return <SecondaryTemplate path={PATH} backFallback="/people" heroPlaceholder={false} />;
}
