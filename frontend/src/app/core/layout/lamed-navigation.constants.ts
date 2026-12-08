export interface LamedNavLink {
  label: string;
  path: string;
}

export interface LamedSocialLink {
  id: 'youtube' | 'instagram' | 'tiktok';
  label: string;
  handle: string;
  url: string;
}

export const LAMED_CONTACT_EMAIL = 'lamedchanel@gmail.com';

export const LAMED_NAV_LINKS: readonly LamedNavLink[] = [
  { label: 'Artigos', path: '/artigos' },
  { label: 'Materiais Extras', path: '/materiais-extras' },
  { label: 'Vídeos', path: '/videos' },
  { label: 'Guia de Estudos', path: '/guia-de-estudos' },
  { label: 'Abraços', path: '/abracos' },
  { label: 'Sobre', path: '/sobre' },
];

export const LAMED_INSTITUTIONAL_LINKS: readonly LamedNavLink[] = [
  { label: 'Sobre o Lamed', path: '/sobre' },
  { label: 'Apoie o Ministério', path: '/apoie' },
  { label: 'Contato e Oração', path: '/contato' },
  { label: 'Siga-nos', path: '/siga-nos' },
  { label: 'Termos de Uso', path: '/termos-de-uso' },
  { label: 'Política de Privacidade', path: '/politica-de-privacidade' },
];

export const LAMED_SOCIAL_LINKS: readonly LamedSocialLink[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    handle: '@Lamed148',
    url: 'https://www.youtube.com/@Lamed148',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    handle: '@lamed148',
    url: 'https://www.instagram.com/lamed148/',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    handle: '@lamed148',
    url: 'https://www.tiktok.com/@lamed148',
  },
];
