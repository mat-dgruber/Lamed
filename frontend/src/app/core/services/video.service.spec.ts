import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { VideoService } from './video.service';

describe('VideoService', () => {
  const setup = () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(VideoService),
      httpMock: TestBed.inject(HttpTestingController),
    };
  };

  it('lists videos with is_short, quarter_key, only_active and cursor filters', () => {
    const { service, httpMock } = setup();

    service
      .list({
        limit: 12,
        start_after_id: 'yt-1',
        only_active: true,
        is_short: false,
        quarter_key: '2026-Q4',
        lesson_key: '2026-Q4-L10',
        q: 'tempo',
      })
      .subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/videos/');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('limit')).toBe('12');
    expect(req.request.params.get('start_after_id')).toBe('yt-1');
    expect(req.request.params.get('only_active')).toBe('true');
    expect(req.request.params.get('is_short')).toBe('false');
    expect(req.request.params.get('quarter_key')).toBe('2026-Q4');
    expect(req.request.params.get('lesson_key')).toBe('2026-Q4-L10');
    expect(req.request.params.get('q')).toBe('tempo');
    req.flush({ items: [], next_cursor: null });
    httpMock.verify();
  });

  it('fetches video by id', () => {
    const { service, httpMock } = setup();
    let result: unknown;

    service.getById('dQw4w9WgXcQ').subscribe((res) => {
      result = res;
    });

    const req = httpMock.expectOne('/api/videos/dQw4w9WgXcQ');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 'dQw4w9WgXcQ', title: 'Aula 10', is_short: false });
    expect(result).toEqual({ id: 'dQw4w9WgXcQ', title: 'Aula 10', is_short: false });
    httpMock.verify();
  });
});
