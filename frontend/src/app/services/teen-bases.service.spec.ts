import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import {
  HugRequestPayload,
  TeenBaseSummary,
  TeenBasesService,
} from './teen-bases.service';

describe('TeenBasesService', () => {
  let service: TeenBasesService;
  let httpMock: HttpTestingController;

  const mockSummary: TeenBaseSummary = {
    uf_counts: { SP: 1 },
    total_bases: 1,
    total_hugs: 12,
    top_bases: [
      {
        normalized_key: 'ibc-jovem-sao-paulo-sp',
        name: 'IBC Jovem',
        city: 'São Paulo',
        uf: 'SP',
        hugs_count: 12,
        active: true,
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TeenBasesService, provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(TeenBasesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('fetches the summary and updates its signal', () => {
    expect(service.summary()).toBeNull();

    service.getSummary().subscribe((summary) => expect(summary).toEqual(mockSummary));

    const request = httpMock.expectOne(`${environment.apiUrl}/teen-bases/summary`);
    expect(request.request.method).toBe('GET');
    request.flush(mockSummary);

    expect(service.summary()).toEqual(mockSummary);
  });

  it('submits a hug request', () => {
    const payload: HugRequestPayload = {
      base_name: 'IBC Jovem',
      city: 'São Paulo',
      uf: 'SP',
      message: 'Um abraço!',
    };
    const response = { message: 'Request created successfully' };

    service.submitRequest(payload).subscribe((result) => expect(result).toEqual(response));

    const request = httpMock.expectOne(`${environment.apiUrl}/teen-bases/requests`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush(response);
  });
});
