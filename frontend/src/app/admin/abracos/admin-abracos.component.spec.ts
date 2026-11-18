import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { AdminAbracosComponent, HugRequest } from './admin-abracos.component';
import { environment } from '../../../environments/environment';

describe('AdminAbracosComponent', () => {
  let component: AdminAbracosComponent;
  let fixture: ComponentFixture<AdminAbracosComponent>;
  let httpMock: HttpTestingController;

  const API = `${environment.apiUrl}/admin/teen-bases`;

  const mockPending: HugRequest[] = [
    {
      id: 'req1',
      base_name: 'Base Centro',
      city: 'São Paulo',
      uf: 'SP',
      church: 'Igreja Central',
      message: 'Queremos uma base teen na região.',
      author_name: 'Maria',
      status: 'pending',
      origin: 'web',
      youtube_comment_id: null,
      youtube_video_id: null,
      created_at: '2026-11-17T10:00:00Z',
      resolved_at: null,
      resolved_by: null,
    },
    {
      id: 'req2',
      base_name: 'Base Norte',
      city: 'Campinas',
      uf: 'SP',
      church: 'Igreja Norte',
      message: 'Pedido de abraço teen.',
      author_name: 'João',
      status: 'pending',
      origin: 'youtube',
      youtube_comment_id: 'c1',
      youtube_video_id: 'v1',
      created_at: '2026-11-17T11:00:00Z',
      resolved_at: null,
      resolved_by: null,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAbracosComponent, HttpClientTestingModule],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAbracosComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function initList() {
    fixture.detectChanges();
    const req = httpMock.expectOne(`${API}/requests?status_filter=pending`);
    expect(req.request.method).toBe('GET');
    req.flush(mockPending);
  }

  it('should create component', () => {
    initList();
    expect(component).toBeTruthy();
  });

  it('should render 2 pending requests', () => {
    initList();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Base Centro');
    expect(el.textContent).toContain('Base Norte');
    expect(el.querySelectorAll('[data-request]').length).toBe(2);
  });

  it('approve should POST and remove item from list', () => {
    initList();

    component.approve(mockPending[0]);

    const post = httpMock.expectOne(`${API}/requests/req1/approve`);
    expect(post.request.method).toBe('POST');
    post.flush({ status: 'approved' });

    expect(component.requests().length).toBe(1);
    expect(component.requests()[0].id).toBe('req2');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('aprovado');
    expect(el.textContent).not.toContain('Base Centro');
  });

  it('reject should POST and remove item from list', () => {
    initList();

    component.reject(mockPending[1]);

    const post = httpMock.expectOne(`${API}/requests/req2/reject`);
    expect(post.request.method).toBe('POST');
    post.flush({ status: 'rejected' });

    expect(component.requests().length).toBe(1);
    expect(component.requests()[0].id).toBe('req1');
  });

  it('import youtube should POST and display imported count', () => {
    initList();

    component.importYoutube();

    const post = httpMock.expectOne(`${API}/import-youtube`);
    expect(post.request.method).toBe('POST');
    post.flush({ imported: 3 });

    expect(component.importedCount()).toBe(3);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('3');
  });

  it('GET error should show error state with retry', () => {
    fixture.detectChanges();
    const req = httpMock.expectOne(`${API}/requests?status_filter=pending`);
    req.flush('boom', { status: 500, statusText: 'Server Error' });

    expect(component.error()).toBeTrue();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Erro');
    const retry = el.querySelector('button[data-retry]') as HTMLButtonElement;
    expect(retry).toBeTruthy();

    // retry fires a new GET
    retry.click();
    const retryReq = httpMock.expectOne(`${API}/requests?status_filter=pending`);
    retryReq.flush(mockPending);
    expect(component.error()).toBeFalse();
  });
});
