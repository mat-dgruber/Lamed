import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BibleService } from './bible.service';

describe('BibleService', () => {
  const setup = () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(BibleService),
      httpMock: TestBed.inject(HttpTestingController),
    };
  };

  it('fetches Bible books with optional version', () => {
    const { service, httpMock } = setup();

    service.getBooks('blivre').subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/bible/books');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('version')).toBe('blivre');
    req.flush({ books: [{ name: 'Gênesis', abbr: 'Gn', chapters: 50 }] });
    httpMock.verify();
  });

  it('fetches a Bible chapter', () => {
    const { service, httpMock } = setup();

    service.getChapter('João', 3).subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('book')).toBe('João');
    expect(req.request.params.get('chapter')).toBe('3');
    expect(req.request.params.has('version')).toBe(false);
    req.flush({ book: 'João', chapter: 3, version: 'blivre', verses: [] });
    httpMock.verify();
  });

  it('fetches a Bible verse', () => {
    const { service, httpMock } = setup();

    service.getVerse('Ap', 12, 17, 'acf').subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/bible/verse');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('book')).toBe('Ap');
    expect(req.request.params.get('chapter')).toBe('12');
    expect(req.request.params.get('verse')).toBe('17');
    expect(req.request.params.get('version')).toBe('acf');
    req.flush({ book: 'Apocalipse', chapter: 12, verse: 17, text: '...', version: 'acf' });
    httpMock.verify();
  });

  it('lists study trails', () => {
    const { service, httpMock } = setup();
    let result: unknown;

    service.listStudyTrails().subscribe((res) => {
      result = res;
    });

    const req = httpMock.expectOne('/api/study-trails/');
    expect(req.request.method).toBe('GET');
    const trails = { items: [{ id: 's1', title: 'Grande Conflito', articles_count: 4 }] };
    req.flush(trails);
    expect(result).toEqual(trails);
    httpMock.verify();
  });
});
