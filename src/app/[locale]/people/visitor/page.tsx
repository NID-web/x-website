// Visitor / President of India — a People child on the secondary template
// (STAGE-0-NOTES §124), CMS-owned since §158.
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";
import { getPage } from "@/lib/content/getPage";

const PATH = "/people/visitor";

export const generateMetadata = () => secondaryMetadata(PATH);

export default async function VisitorPage() {
  // The back link follows the visitor, else goes to People; no hero and no box.
  // The document's thumbnail is the portrait above the key info, the faculty
  // pages' slot (§83, §158); none in a FIXTURE build. The band is "More in People".
  const response = await getPage(PATH);
  return <SecondaryTemplate path={PATH} backFallback="/people" heroPlaceholder={false} portrait={response?.portrait} />;
}
