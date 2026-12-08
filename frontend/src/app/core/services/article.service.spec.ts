import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ArticleService } from './article.service';

describe('ArticleService', () => {
  const setup = () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(ArticleService),
      httpMock: TestBed.inject(HttpTestingController),
    };
  };

  it('lists articles with optional filters and cursor params', () => {
    const { service, httpMock } = setup();
    let result: unknown;

    service
      .list({
        limit: 12,
        start_after_id: 'art-11',
        q: 'aliança',
        pillar: 'exegese',
        author: 'Maria Izabela',
        book: 'Gênesis',
        series_id: 'pentateuco',
        lesson_key: '2026-Q4-L10',
      })
      .subscribe((res) => {
        result = res;
      });

    const req = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('limit')).toBe('12');
    expect(req.request.params.get('start_after_id')).toBe('art-11');
    expect(req.request.params.get('q')).toBe('aliança');
    expect(req.request.params.get('pillar')).toBe('exegese');
    expect(req.request.params.get('author')).toBe('Maria Izabela');
    expect(req.request.params.get('book')).toBe('Gênesis');
    expect(req.request.params.get('series_id')).toBe('pentateuco');
    expect(req.request.params.get('lesson_key')).toBe('2026-Q4-L10');

    const payload = { items: [{ id: 'art-12', title: 'Aliança' }], next_cursor: null };
    req.flush(payload);
    expect(result).toEqual(payload);
    httpMock.verify();
  });

  it('lists articles without params cleanly', () => {
    const { service, httpMock } = setup();

    service.list().subscribe();

    const req = httpMock.expectOne('/api/articles/');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    req.flush({ items: [], next_cursor: null });
    httpMock.verify();
  });

  it('gets an article by id or slug with URL encoding', () => {
    const { service, httpMock } = setup();
    let result: unknown;

    service.getById('o-tempo-de-angustia').subscribe((res) => {
      result = res;
    });

    const req = httpMock.expectOne('/api/articles/o-tempo-de-angustia');
    expect(req.request.method).toBe('GET');
    const detail = { id: 'art-1', title: 'O Tempo de Angústia', content: '<p>Estudo</p>' };
    req.flush(detail);
    expect(result).toEqual(detail);
    httpMock.verify();
  });
});
