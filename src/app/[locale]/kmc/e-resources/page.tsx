// E-Resources — KMC's one child page, nid.edu's list as it reads: every group
// a links section two-up across columns 2–3, as RTI's index (STAGE-0-NOTES §125).
import {
  SecondaryTemplate,
  secondaryMetadata,
} from "@/components/sections/SecondaryTemplate";

const PATH = "/kmc/e-resources";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function KmcEResourcesPage() {
  return (
    <SecondaryTemplate
      path={PATH}
      backFallback="/kmc"
      heroPlaceholder={false}
      twoUpLinks={
        new Set([
          "section-kmc-er-databases",
          "section-kmc-er-books",
          "section-kmc-er-journals",
          "section-kmc-er-free-books",
          "section-kmc-er-free-journals",
          "section-kmc-er-free-thesis",
        ])
      }
    />
  );
}
