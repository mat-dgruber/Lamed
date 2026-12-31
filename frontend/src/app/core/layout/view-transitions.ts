import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';
import { isExploradoresPath } from '../models/vertical.model';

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

function silence(promise: Promise<unknown> | undefined): void {
  promise?.catch(() => undefined);
}

export function onViewTransitionCreated({ transition, from, to }: ViewTransitionInfo): void {
  const vt = transition as ViewTransition & {
    ready?: Promise<void>;
    updateCallbackDone?: Promise<void>;
  };
  silence(vt.finished);
  silence(vt.ready);
  silence(vt.updateCallbackDone);

  const fromPath = pathOf(from);
  const toPath = pathOf(to);
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (fromPath === toPath || reduce) {
    transition.skipTransition();
    return;
  }
  const fromExploradores = isExploradoresPath(fromPath);
  const toExploradores = isExploradoresPath(toPath);
  const root = document.documentElement;
  if (fromExploradores !== toExploradores) {
    root.dataset['vt'] = toExploradores ? 'to-exploradores' : 'to-adolescentes';
  } else {
    root.dataset['vt'] = fromPath === '/' ? 'leave-home' : toPath === '/' ? 'enter-home' : 'page';
  }
  silence(transition.finished.finally(() => delete root.dataset['vt']));
}
