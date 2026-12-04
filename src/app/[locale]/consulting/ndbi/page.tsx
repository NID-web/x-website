// National Design Business Incubator — a Consulting & Entrepreneurship child on
// the secondary template, fixture-only as CTL is (STAGE-0-NOTES §124).
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/consulting/ndbi";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function NationalDesignBusinessIncubatorPage() {
  // The back link follows the visitor, else goes to Consulting & Entrepreneurship;
  // no photograph, so no hero and no box.
  return <SecondaryTemplate path={PATH} backFallback="/consulting" heroPlaceholder={false} />;
}
