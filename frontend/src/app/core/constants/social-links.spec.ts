import { describe, expect, it } from 'vitest';
import { LAMED_SOCIAL_LINKS } from './social-links';

describe('LAMED_SOCIAL_LINKS', () => {
  it('exposes the official Lamed social links and email', () => {
    expect(LAMED_SOCIAL_LINKS).toEqual({
      site: 'https://lamed148.com.br',
      youtube: 'https://www.youtube.com/@Lamed148',
      youtubeJoin: 'https://www.youtube.com/@Lamed148/join',
      instagram: 'https://www.instagram.com/lamed148/',
      tiktok: 'https://www.tiktok.com/@lamed148',
      email: 'lamedchanel@gmail.com',
    });
  });

  it('is frozen against runtime mutation', () => {
    expect(Object.isFrozen(LAMED_SOCIAL_LINKS)).toBe(true);
  });
});
