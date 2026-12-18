import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { HomeService } from './home.service';

describe('HomeService', () => {
  it('fetches aggregated home summary', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(HomeService);
    const httpMock = TestBed.inject(HttpTestingController);
    let result: unknown;

    service.getSummary().subscribe((res) => {
      result = res;
    });

    const req = httpMock.expectOne('/api/home/summary');
    expect(req.request.method).toBe('GET');
    const summary = {
      latest_bundle: null,
      latest_articles: [],
      latest_videos: [],
      stats: { total_articles: 28, total_bundles: 44, total_videos: 386 },
      abracos_kpis: {
        total_hugs: 100,
        total_bases: 40,
        ufs_reached: 15,
        countries_reached: 2,
        uf_counts: {},
        international_counts: {},
      },
    };
    req.flush(summary);
    expect(result).toEqual(summary);
    httpMock.verify();
  });
});
