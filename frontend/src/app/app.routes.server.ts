import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Estratégia SSR Híbrido (Subspec 12 & ADR 0002):
 * - RenderMode.Server: rotas dinâmicas públicas (/, /artigos, /article/:id, /materiais-extras,
 *   /bundle/:id, /videos, /guia-de-estudos, /abracos, /sobre, /siga-nos)
 * - RenderMode.Prerender: páginas estáticas (/apoie, /contato, /termos-de-uso, /politica-de-privacidade)
 * - RenderMode.Client: rotas restritas (/admin/**)
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'apoie', renderMode: RenderMode.Prerender },
  { path: 'contato', renderMode: RenderMode.Prerender },
  { path: 'termos-de-uso', renderMode: RenderMode.Prerender },
  { path: 'politica-de-privacidade', renderMode: RenderMode.Prerender },
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'exploradores/**', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Server },
];
