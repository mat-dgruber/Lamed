import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TeenBasesService } from './teen-bases.service';

describe('TeenBasesService', () => {
  const setup = () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(TeenBasesService),
      httpMock: TestBed.inject(HttpTestingController),
    };
  };

  it('fetches teen bases KPIs', () => {
    const { service, httpMock } = setup();
    let result: unknown;

    service.getKpis().subscribe((res) => {
      result = res;
    });

    const req = httpMock.expectOne('/api/teen-bases/kpis');
    expect(req.request.method).toBe('GET');
    const kpis = {
      total_hugs: 120,
      total_bases: 45,
      ufs_reached: 18,
      countries_reached: 3,
      uf_counts: { SP: 12 },
      international_counts: { PT: 2 },
    };
    req.flush(kpis);
    expect(result).toEqual(kpis);
    httpMock.verify();
  });

  it('fetches teen bases ranking with optional filters', () => {
    const { service, httpMock } = setup();

    service.getRanking({ uf: 'SP', q: 'Alfa', limit: 50, country_code: 'BR' }).subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('uf')).toBe('SP');
    expect(req.request.params.get('q')).toBe('Alfa');
    expect(req.request.params.get('limit')).toBe('50');
    expect(req.request.params.get('country_code')).toBe('BR');
    req.flush({ items: [] });
    httpMock.verify();
  });

  it('creates an anonymous LGPD-compliant hug request', () => {
    const { service, httpMock } = setup();
    const payload = {
      base_name: 'Base Alfa',
      church_or_district: 'IASD Central',
      city: 'Campinas',
      state_code: 'SP',
      country_code: 'BR',
      message: 'Manda um abraço para nossa base!',
    };

    service.createHugRequest(payload).subscribe();

    const req = httpMock.expectOne('/api/teen-bases/requests');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({ id: 'req-1', status: 'pending' });
    httpMock.verify();
  });
});
