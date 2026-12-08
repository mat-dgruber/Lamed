import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BundleService } from './bundle.service';

describe('BundleService', () => {
  const setup = () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(BundleService),
      httpMock: TestBed.inject(HttpTestingController),
    };
  };

  it('lists bundles with quarter, resource_type and search filters', () => {
    const { service, httpMock } = setup();

    service
      .list({
        limit: 12,
        start_after_id: 'b-10',
        year: 2026,
        quarter: 4,
        resource_type: 'slides',
        q: 'angustia',
        lesson_key: '2026-Q4-L10',
      })
      .subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/bundles/');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('year')).toBe('2026');
    expect(req.request.params.get('quarter')).toBe('4');
    expect(req.request.params.get('resource_type')).toBe('slides');
    expect(req.request.params.get('q')).toBe('angustia');
    expect(req.request.params.get('lesson_key')).toBe('2026-Q4-L10');
    req.flush({ items: [], next_cursor: null });
    httpMock.verify();
  });

  it('fetches latest active bundle', () => {
    const { service, httpMock } = setup();
    let result: unknown;

    service.getLatest().subscribe((res) => {
      result = res;
    });

    const req = httpMock.expectOne('/api/bundles/latest');
    expect(req.request.method).toBe('GET');
    const latest = { id: 'b-44', title: 'Lição 10', zip_url: 'https://storage.googleapis.com/b.zip' };
    req.flush(latest);
    expect(result).toEqual(latest);
    httpMock.verify();
  });

  it('fetches bundle detail by id', () => {
    const { service, httpMock } = setup();

    service.getById('b-44').subscribe();

    const req = httpMock.expectOne('/api/bundles/b-44');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 'b-44', title: 'Lição 10' });
    httpMock.verify();
  });
});
