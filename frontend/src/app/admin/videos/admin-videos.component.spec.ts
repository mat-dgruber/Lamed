import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { VideoItem } from '../../core/services/video.service';
import { ToastService } from '../../shared/ui';
import { AdminApiService, AdminSessionUser } from '../admin-api.service';
import { AdminVideosComponent } from './admin-videos.component';

const ADMIN_USER: AdminSessionUser = {
  uid: 'admin-1',
  email: 'admin@lamed148.com.br',
  role: 'admin',
  authenticated: true,
};

const EDITOR_USER: AdminSessionUser = {
  uid: 'editor-1',
  email: 'editor@lamed148.com.br',
  role: 'editor',
  authenticated: true,
};

const MOCK_VIDEOS: VideoItem[] = [
  {
    id: 'yt-101',
    title: 'Lição 10 — O Tempo de Deus',
    is_short: false,
    is_active: true,
    published_at: '2026-10-10T12:00:00Z',
    quarter_key: '2026-Q4',
    playlist_title: '4º Trimestre 2026',
    lesson_key: '2026-Q4-L10',
  },
  {
    id: 'yt-102',
    title: 'Pílula 01 — Fé em 60s',
    is_short: true,
    is_active: false,
    published_at: '2026-10-11T12:00:00Z',
    quarter_key: '2026-Q4',
    playlist_title: 'Shorts 2026',
    lesson_key: null,
  },
];

describe('AdminVideosComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  const setup = async (user: AdminSessionUser = ADMIN_USER) => {
    await TestBed.configureTestingModule({
      imports: [AdminVideosComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const adminApi = TestBed.inject(AdminApiService);
    adminApi.setSessionUser(user);

    const toast = TestBed.inject(ToastService);
    toast.clear();

    const fixture = TestBed.createComponent(AdminVideosComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    return { fixture, httpMock, adminApi, toast };
  };

  it('loads videos list and renders responsive table and cards with tabular-nums', async () => {
    const { fixture, httpMock } = await setup();

    const req = httpMock.expectOne((r) => r.url === '/api/admin/videos');
    expect(req.request.method).toBe('GET');
    req.flush({
      items: MOCK_VIDEOS,
      next_cursor: 'yt-102',
      available_quarters: ['2026-Q4', '2026-Q3'],
      total: 2,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Lição 10 — O Tempo de Deus');
    expect(el.textContent).toContain('Pílula 01 — Fé em 60s');
    expect(el.textContent).toContain('2026-Q4-L10');
    expect(el.querySelector('table')).not.toBeNull();
    expect(el.querySelectorAll('[data-part="cards"] > li').length).toBe(2);
    httpMock.verify();
  });

  it('syncs YouTube incrementally for editor and refreshes list', async () => {
    const { fixture, httpMock, toast } = await setup(EDITOR_USER);

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({
      items: MOCK_VIDEOS,
      next_cursor: null,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="import-history-btn"]')).toBeNull();

    const syncBtn = el.querySelector('[data-testid="sync-youtube-btn"] button') as HTMLButtonElement;
    syncBtn.click();
    fixture.detectChanges();

    const syncReq = httpMock.expectOne('/api/admin/sync-youtube');
    expect(syncReq.request.method).toBe('POST');
    syncReq.flush({ synced: 4, created: 2, updated: 2 });

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({
      items: MOCK_VIDEOS,
      next_cursor: null,
    });
    fixture.detectChanges();

    expect(toast.toasts().some((t) => t.tone === 'success' && t.message.includes('4'))).toBe(true);
    httpMock.verify();
  });

  it('allows admin to import 27 playlists history after modal confirmation', async () => {
    const { fixture, httpMock, toast } = await setup(ADMIN_USER);

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({
      items: MOCK_VIDEOS,
      next_cursor: null,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const importBtn = el.querySelector(
      '[data-testid="import-history-btn"] button',
    ) as HTMLButtonElement;
    expect(importBtn).not.toBeNull();
    importBtn.click();
    fixture.detectChanges();

    const confirmBtn = document.body.querySelector(
      '[data-testid="confirm-import-history-btn"]',
    ) as HTMLButtonElement;
    expect(confirmBtn).not.toBeNull();
    confirmBtn.click();
    fixture.detectChanges();

    const importReq = httpMock.expectOne('/api/admin/videos/import-history');
    expect(importReq.request.method).toBe('POST');
    importReq.flush({ synced: 386 });

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({
      items: MOCK_VIDEOS,
      next_cursor: null,
    });
    fixture.detectChanges();

    expect(toast.toasts().some((t) => t.message.includes('386'))).toBe(true);
    httpMock.verify();
  });

  it('filters by quarter_key and is_short', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({
      items: MOCK_VIDEOS,
      available_quarters: ['2026-Q4', '2026-Q3'],
      next_cursor: null,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const quarterHost = el.querySelector('lmd-select[data-testid="quarter-filter"]') as HTMLElement;
    (quarterHost.querySelector('button[role="combobox"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const q3Opt = Array.from(quarterHost.querySelectorAll('[role="option"]')).find((o) =>
      o.textContent?.includes('2026-Q3'),
    ) as HTMLButtonElement;
    q3Opt.click();
    fixture.detectChanges();

    const qReq = httpMock.expectOne(
      (r) => r.url === '/api/admin/videos' && r.params.get('quarter_key') === '2026-Q3',
    );
    qReq.flush({ items: [], next_cursor: null });
    fixture.detectChanges();

    const shortsFilter = el.querySelector('[data-testid="type-filter-shorts"]') as HTMLButtonElement;
    shortsFilter.click();
    fixture.detectChanges();

    const sReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/admin/videos' &&
        r.params.get('quarter_key') === '2026-Q3' &&
        r.params.get('is_short') === 'true',
    );
    sReq.flush({ items: [MOCK_VIDEOS[1]], next_cursor: null });
    fixture.detectChanges();

    expect(el.textContent).toContain('Pílula 01 — Fé em 60s');
    httpMock.verify();
  });

  it('selects year/quarter/lesson inline, updates quarter_key and toggles is_active', async () => {
    const { fixture, httpMock, toast } = await setup();

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({
      items: MOCK_VIDEOS,
      next_cursor: null,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const editBtn = el.querySelector('[data-testid="edit-lesson-yt-102"]') as HTMLButtonElement;
    editBtn.click();
    fixture.detectChanges();

    const yearSelect = el.querySelector('[data-testid="lesson-year-yt-102"]') as HTMLSelectElement;
    const quarterSelect = el.querySelector(
      '[data-testid="lesson-quarter-yt-102"]',
    ) as HTMLSelectElement;
    const weekSelect = el.querySelector('[data-testid="lesson-week-yt-102"]') as HTMLSelectElement;

    yearSelect.value = '2026';
    yearSelect.dispatchEvent(new Event('change'));
    quarterSelect.value = '3';
    quarterSelect.dispatchEvent(new Event('change'));
    weekSelect.value = '11';
    weekSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const saveBtn = el.querySelector('[data-testid="save-lesson-yt-102"]') as HTMLButtonElement;
    saveBtn.click();
    fixture.detectChanges();

    const patchLessonReq = httpMock.expectOne('/api/admin/videos/yt-102');
    expect(patchLessonReq.request.method).toBe('PATCH');
    expect(patchLessonReq.request.body).toEqual({
      lesson_key: '2026-Q3-L11',
      quarter_key: '2026-Q3',
    });
    patchLessonReq.flush({ ...MOCK_VIDEOS[1], lesson_key: '2026-Q3-L11', quarter_key: '2026-Q3' });
    fixture.detectChanges();

    expect(el.textContent).toContain('2026-Q3-L11');
    expect(el.textContent).toContain('2026-Q3');

    const toggleBtn = el.querySelector('[data-testid="toggle-active-yt-102"]') as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();

    const patchActiveReq = httpMock.expectOne('/api/admin/videos/yt-102');
    expect(patchActiveReq.request.method).toBe('PATCH');
    expect(patchActiveReq.request.body).toEqual({ is_active: true });
    patchActiveReq.flush({
      ...MOCK_VIDEOS[1],
      lesson_key: '2026-Q3-L11',
      quarter_key: '2026-Q3',
      is_active: true,
    });
    fixture.detectChanges();

    expect(toggleBtn.getAttribute('aria-checked')).toBe('true');
    expect(toast.toasts().length).toBeGreaterThan(0);
    httpMock.verify();
  });

  it('shows the active switch with status-colored text, not white text on a green fill', async () => {
    const { fixture, httpMock } = await setup();
    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({ items: MOCK_VIDEOS, next_cursor: null });
    fixture.detectChanges();

    const active = (fixture.nativeElement as HTMLElement).querySelector(
      'button[role="switch"][aria-checked="true"]',
    ) as HTMLButtonElement;

    expect(active).not.toBeNull();
    expect(active.className).not.toContain('lamed-white');
    expect(active.className).toContain('status-success');
    httpMock.verify();
  });

  it('handles API errors with retry state view', async () => {
    const { fixture, httpMock } = await setup();

    httpMock
      .expectOne((r) => r.url === '/api/admin/videos')
      .flush({ detail: 'Falha temporária' }, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('503');
    const retryBtn = el.querySelector('lmd-state-view button') as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({ items: [], next_cursor: null });
    fixture.detectChanges();

    expect(el.textContent).toContain('Nenhum vídeo encontrado');
    httpMock.verify();
  });

  it('supports search, cursor pagination, unlinking lesson_key and error toasts', async () => {
    const { fixture, httpMock, toast } = await setup(ADMIN_USER);

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({
      items: MOCK_VIDEOS,
      next_cursor: 'yt-102',
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const nextBtn = el.querySelector('lmd-pagination button[data-dir="next"]') as HTMLButtonElement;
    nextBtn.click();
    fixture.detectChanges();

    httpMock
      .expectOne(
        (r) => r.url === '/api/admin/videos' && r.params.get('start_after_id') === 'yt-102',
      )
      .flush({ items: MOCK_VIDEOS, next_cursor: null });
    fixture.detectChanges();

    const prevBtn = el.querySelector('lmd-pagination button[data-dir="prev"]') as HTMLButtonElement;
    prevBtn.click();
    fixture.detectChanges();

    httpMock
      .expectOne((r) => r.url === '/api/admin/videos' && !r.params.has('start_after_id'))
      .flush({ items: MOCK_VIDEOS, next_cursor: null });
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    comp.onSearchChange('Tempo');
    fixture.detectChanges();
    httpMock
      .expectOne((r) => r.url === '/api/admin/videos' && r.params.get('q') === 'Tempo')
      .flush({ items: [MOCK_VIDEOS[0]], next_cursor: null });
    fixture.detectChanges();

    comp.startEditLesson(MOCK_VIDEOS[0]);
    comp.cancelEditLesson();
    expect(comp.editingVideoId()).toBeNull();

    comp.startEditLesson(MOCK_VIDEOS[0]);
    comp.clearLessonKey(MOCK_VIDEOS[0]);
    httpMock
      .expectOne('/api/admin/videos/yt-101')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    comp.onSyncIncremental();
    httpMock
      .expectOne('/api/admin/sync-youtube')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    comp.confirmImportHistory();
    httpMock
      .expectOne('/api/admin/videos/import-history')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    comp.toggleActive(MOCK_VIDEOS[0]);
    httpMock
      .expectOne('/api/admin/videos/yt-101')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    expect(comp.formatDate('')).toBe('—');
    expect(comp.formatDate('invalid-date')).toBe('invalid-date');
    expect(toast.toasts().filter((t) => t.tone === 'danger').length).toBeGreaterThanOrEqual(4);
    httpMock.verify();
  });

  it('cancels the previous list request when the search changes', async () => {
    const { fixture, httpMock } = await setup();
    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({ items: MOCK_VIDEOS, total: 2 });

    fixture.componentInstance.onSearchChange('pa');
    fixture.componentInstance.onSearchChange('pai');
    const pending = httpMock.match((r) => r.url === '/api/admin/videos');

    expect(pending.length).toBe(2);
    expect(pending[0].cancelled).toBe(true);
    pending[1].flush({ items: MOCK_VIDEOS, total: 2 });
    httpMock.verify();
  });

  it('renders the page title through the shared lmd-page-header', async () => {
    const { fixture } = await setup();
    fixture.detectChanges();

    const heading = (fixture.nativeElement as HTMLElement).querySelector('lmd-page-header h1#admin-videos-heading');
    expect(heading?.textContent?.trim()).toBe('Gestão de Vídeos & Shorts');
  });

  it('filters by vertical (Todas | Adolescentes | Exploradores), renders vertical badge and updates video vertical via PATCH', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({
      items: [
        { ...MOCK_VIDEOS[0], vertical: 'adolescentes' },
        { ...MOCK_VIDEOS[1], vertical: 'exploradores' },
      ],
      next_cursor: null,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const verticalGroup = el.querySelector(
      '[role="group"][aria-label="Filtrar por vertical"]',
    ) as HTMLElement;
    expect(verticalGroup).not.toBeNull();
    expect(verticalGroup.textContent).toContain('Todas');
    expect(verticalGroup.textContent).toContain('Adolescentes');
    expect(verticalGroup.textContent).toContain('Exploradores');

    // Badge discreto indicando a vertical na lista
    expect(el.textContent).toContain('Adolescentes');
    expect(el.textContent).toContain('Exploradores');

    const expFilterBtn = el.querySelector('[data-testid="vertical-filter-exploradores"]') as HTMLButtonElement;
    expFilterBtn.click();
    fixture.detectChanges();

    const vReq = httpMock.expectOne(
      (r) => r.url === '/api/admin/videos' && r.params.get('vertical') === 'exploradores',
    );
    vReq.flush({ items: [{ ...MOCK_VIDEOS[1], vertical: 'exploradores' }], next_cursor: null });
    fixture.detectChanges();

    const allFilterBtn = el.querySelector('[data-testid="vertical-filter-all"]') as HTMLButtonElement;
    allFilterBtn.click();
    fixture.detectChanges();

    const allReq = httpMock.expectOne(
      (r) => r.url === '/api/admin/videos' && !r.params.has('vertical'),
    );
    allReq.flush({
      items: [
        { ...MOCK_VIDEOS[0], vertical: 'adolescentes' },
        { ...MOCK_VIDEOS[1], vertical: 'exploradores' },
      ],
      next_cursor: null,
    });
    fixture.detectChanges();

    // Edita vertical inline e envia PATCH /api/admin/videos/:id
    const editVerticalBtn = el.querySelector('[data-testid="edit-vertical-yt-101"]') as HTMLButtonElement;
    editVerticalBtn.click();
    fixture.detectChanges();

    const verticalSelect = el.querySelector('[data-testid="vertical-select-yt-101"]') as HTMLSelectElement;
    verticalSelect.value = 'exploradores';
    verticalSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const patchVerticalReq = httpMock.expectOne('/api/admin/videos/yt-101');
    expect(patchVerticalReq.request.method).toBe('PATCH');
    expect(patchVerticalReq.request.body).toEqual({ vertical: 'exploradores' });
    patchVerticalReq.flush({ ...MOCK_VIDEOS[0], vertical: 'exploradores' });
    fixture.detectChanges();

    httpMock.verify();
  });
});
