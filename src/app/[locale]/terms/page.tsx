// Terms & Conditions, a footer page, on the secondary template (STAGE-0-NOTES §169).
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";

const PATH = "/terms";

export const generateMetadata = () => secondaryMetadata(PATH);

export default function TermsPage() {
  // Careers' shape (§101): the back link follows the visitor, else goes Home;
  // no band.
  // The CMS hero has no alt text and is refused, so the page closes up
  // rather than drawing an empty box.
  return <SecondaryTemplate path={PATH} backFallback="/" heroPlaceholder={false} />;
}
