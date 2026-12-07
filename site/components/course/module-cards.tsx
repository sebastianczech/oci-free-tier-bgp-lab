import { Card, Cards } from 'fumadocs-ui/components/card';
import { getModules } from '@/lib/course';

/** The published modules as cards, in course order. Used in content/docs/index.mdx. */
export function ModuleCards() {
  return (
    <Cards>
      {getModules()
        .filter((m) => m.published)
        .map((m) => (
          <Card key={m.slug} title={`${m.number}. ${m.title}`} href={m.url}>
            {m.summary}
          </Card>
        ))}
    </Cards>
  );
}
