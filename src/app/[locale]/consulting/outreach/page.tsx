// Outreach Programmes — a Consulting & Entrepreneurship child on the secondary
// template, fixture-only as CTL is (STAGE-0-NOTES §124).
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/consulting/outreach";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function OutreachProgrammesPage() {
  // The back link follows the visitor, else goes to Consulting & Entrepreneurship;
  // no photograph, so no hero and no box. The band is "More in Consulting &
  // Entrepreneurship" from the back-nav label.
  return <SecondaryTemplate path={PATH} backFallback="/consulting" heroPlaceholder={false} />;
}
