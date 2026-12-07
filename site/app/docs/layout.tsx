import { source } from '@/lib/source';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { baseOptions } from '@/lib/layout.shared';
import { getModules } from '@/lib/course';
import { CourseProgress } from '@/components/course/course-progress';

export default function Layout({ children }: LayoutProps<'/docs'>) {
  const modules = getModules().filter((m) => m.published);

  return (
    <DocsLayout
      tree={source.getPageTree()}
      {...baseOptions()}
      sidebar={{
        banner: (
          <CourseProgress
            lessons={modules.flatMap((m) => m.lessons.map((l) => l.id))}
            quizzes={modules.map((m) => m.quizId)}
          />
        ),
      }}
    >
      {children}
    </DocsLayout>
  );
}
