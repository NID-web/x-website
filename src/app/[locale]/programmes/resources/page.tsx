// Resources — a Programmes child on the secondary template, CMS-owned (STAGE-0-NOTES
// §104, §195): the document's standfirst, then its lab lists in CMS order.
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";
import { RESOURCES_PATH } from "@/lib/content/resources";

export const generateMetadata = () => secondaryMetadata(RESOURCES_PATH);

export default function ResourcesPage() {
  // Every list's labs two across in columns 2–3, however many lists the CMS
  // sends and whatever their titles; no photograph, so no hero.
  return <SecondaryTemplate path={RESOURCES_PATH} backFallback="/programmes" heroPlaceholder={false} twoUpLinks />;
}
