// National Design Business Incubator — a Consulting & Entrepreneurship child on
// the secondary template, from its CMS document (STAGE-0-NOTES §124, §184).
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/consulting/ndbi";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function NationalDesignBusinessIncubatorPage() {
  // The back link is the parent, else Consulting & Entrepreneurship.
  // The hero is the CMS's; with none sent, no box.
  return <SecondaryTemplate path={PATH} backFallback="/consulting" heroPlaceholder={false} />;
}
