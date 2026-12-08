export interface LamedSocialLinks {
  readonly site: string;
  readonly youtube: string;
  readonly youtubeJoin: string;
  readonly instagram: string;
  readonly tiktok: string;
  readonly email: string;
}

export const LAMED_SOCIAL_LINKS: LamedSocialLinks = Object.freeze({
  site: 'https://lamed148.com.br',
  youtube: 'https://www.youtube.com/@Lamed148',
  youtubeJoin: 'https://www.youtube.com/@Lamed148/join',
  instagram: 'https://www.instagram.com/lamed148/',
  tiktok: 'https://www.tiktok.com/@lamed148',
  email: 'lamedchanel@gmail.com',
} as const);
