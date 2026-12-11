import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

function pathOf(snapshot: ActivatedRouteSnapshot): string {
  // Rota de 1º nível basta para decidir Home vs página e "mesma página".
  const segments: string[] = [];
  let node: ActivatedRouteSnapshot | null = snapshot;
  while (node) {
    segments.push(...(node.url ?? []).map((s) => s.path));
    node = node.firstChild ?? null;
  }
  return '/' + segments.join('/');
}

export function onViewTransitionCreated({ transition, from, to }: ViewTransitionInfo): void {
  const fromPath = pathOf(from);
  const toPath = pathOf(to);
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (fromPath === toPath || reduce) {
    transition.skipTransition();
    return;
  }
  const root = document.documentElement;
  root.dataset['vt'] = fromPath === '/' ? 'leave-home' : toPath === '/' ? 'enter-home' : 'page';
  transition.finished.finally(() => delete root.dataset['vt']);
}
