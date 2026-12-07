import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import { ModuleProgress } from '@/components/course/module-progress';
import { Quiz } from '@/components/course/quiz';
import { BgpStates } from '@/components/course/bgp-states';
import { ModuleCards } from '@/components/course/module-cards';

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    // Course components, available in every .mdx page without an import.
    ModuleProgress,
    Quiz,
    BgpStates,
    ModuleCards,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
