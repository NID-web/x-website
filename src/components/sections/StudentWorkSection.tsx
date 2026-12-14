import { GridItem } from "@/components/layout/GridItem";
import { Title } from "@/components/spine/Title";
import { SectionBody } from "@/components/sections/parts";
import { StudentWorkDeck } from "@/components/sections/StudentWorkDeck";
import type { StudentWorkCard } from "@/lib/content/editorial";
import type { StaticMark } from "@/lib/static-markers";

/**
 * A discipline's student work (STAGE-0-NOTES §72, §179): the section's prose
 * in columns 2–3; the works as a deck — one on the stage in columns 2–4 (2–3
 * at three columns, stacked below that), its panel (title, student,
 * description, arrow) in column 1, every work a tile below. A description and
 * an arrow render only with text and a real URL.
 */
export function StudentWorkSection({
  title,
  body,
  works,
  staticMark,
}: {
  title: string;
  body?: string;
  works: StudentWorkCard[];
  staticMark?: StaticMark;
}) {
  return (
    <GridItem as="section" span={4} subgrid {...staticMark}>
      <Title variant="section">{title}</Title>
      {body && <SectionBody body={body} />}
      <StudentWorkDeck works={works} />
    </GridItem>
  );
}
