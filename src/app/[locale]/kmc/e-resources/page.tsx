// e-Resources — KMC's one child page, CMS-owned (STAGE-0-NOTES §125, §193). The
// KMC staff add and rename its sections in the CMS, so nothing here names one:
// every links section is two-up across columns 2–3, as RTI's index, and the
// rest is text, in the CMS's order.
import {
  SecondaryTemplate,
  secondaryMetadata,
} from "@/components/sections/SecondaryTemplate";

const PATH = "/kmc/e-resources";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function KmcEResourcesPage() {
  return <SecondaryTemplate path={PATH} backFallback="/kmc" heroPlaceholder={false} twoUpLinks />;
}
