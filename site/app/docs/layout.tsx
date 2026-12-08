import { source } from '@/lib/source';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import type * as PageTree from 'fumadocs-core/page-tree';
import { baseOptions } from '@/lib/layout.shared';
import { getModules, type ModuleInfo } from '@/lib/course';
import { CourseProgress } from '@/components/course/course-progress';
import { SidebarStatus } from '@/components/course/sidebar-status';

/** Draws each module as a tree in the sidebar, with the state of every lesson and quiz. */
function withStatus(tree: PageTree.Root, modules: ModuleInfo[]): PageTree.Root {
  const status = new Map<string, { kind: 'lesson' | 'quiz'; id: string }>();
  for (const m of modules) {
    for (const l of m.lessons) status.set(l.url, { kind: 'lesson', id: l.id });
    status.set(m.quizUrl, { kind: 'quiz', id: m.quizId });
  }

  const visit = (node: PageTree.Node, last: boolean): PageTree.Node => {
    if (node.type === 'folder') {
      return { ...node, children: node.children.map((child, i, all) => visit(child, i === all.length - 1)) };
    }
    const item = node.type === 'page' ? status.get(node.url) : undefined;
    return item ? { ...node, icon: <SidebarStatus {...item} last={last} /> } : node;
  };
  return { ...tree, children: tree.children.map((child) => visit(child, false)) };
}

export default function Layout({ children }: LayoutProps<'/docs'>) {
  const modules = getModules().filter((m) => m.published);

  return (
    <DocsLayout
      tree={withStatus(source.getPageTree(), modules)}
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
