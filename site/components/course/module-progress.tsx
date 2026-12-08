import { getModule } from '@/lib/course';
import { ModuleChecklist } from './module-checklist';

/** Used in a module's index.mdx: `<ModuleProgress module="bgp-fundamentals" />`. */
export function ModuleProgress({ module }: { module: string }) {
  const info = getModule(module);
  if (!info) throw new Error(`ModuleProgress: unknown module "${module}"`);
  return <ModuleChecklist lessons={info.lessons} quizId={info.quizId} quizUrl={info.quizUrl} />;
}
