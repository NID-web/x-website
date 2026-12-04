// Industry & Online Programmes (I&OP) — a Programmes child on the secondary
// template, fixture-only as CTL is (STAGE-0-NOTES §123).
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/programmes/industry-online";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function IndustryOnlineProgrammesPage() {
  // The back link follows the visitor, else goes to Programmes.
  return <SecondaryTemplate path={PATH} backFallback="/programmes" />;
}
