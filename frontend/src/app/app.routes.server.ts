import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Estratégia SSR Híbrido (Subspec 12 & ADR 0002):
 * - RenderMode.Server: rotas dinâmicas públicas (/, /artigos, /article/:id, /materiais-extras,
 *   /bundle/:id, /videos, /guia-de-estudos, /abracos, /sobre, /siga-nos)
 * - RenderMode.Prerender: páginas estáticas (/apoie, /contato, /termos-de-uso, /politica-de-privacidade)
 * - RenderMode.Client: rotas restritas (/admin/**)
 */
export const serverRoutes: ServerRoute[] = [
  {
    path: '',
    renderMode: RenderMode.Server,
  },
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
