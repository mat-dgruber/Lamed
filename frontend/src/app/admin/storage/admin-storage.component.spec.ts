import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastService } from '../../shared/ui';
import { AdminApiService, AdminSessionUser, AdminStorageInventory } from '../admin-api.service';
import { AdminStorageComponent } from './admin-storage.component';

const ADMIN_USER: AdminSessionUser = {
  uid: 'admin-1',
  role: 'admin',
  authenticated: true,
};

const MOCK_INVENTORY: AdminStorageInventory = {
  total_bytes: 5242880,
  files: [
    {
      path: 'covers/artigo-01.webp',
      folder: 'covers',
      size_bytes: 204800,
      updated_at: '2026-12-01T10:00:00Z',
      is_orphan: false,
    },
    {
      path: 'covers/orfao-antigo.webp',
      folder: 'covers',
      size_bytes: 1024000,
      updated_at: '2026-10-01T10:00:00Z',
      is_orphan: true,
    },
    {
      path: 'bundles-zips/2025-Q1-L01.zip',
      folder: 'bundles-zips',
      size_bytes: 3072000,
      updated_at: '2025-01-10T10:00:00Z',
      is_orphan: true,
    },
    {
      path: 'about/equipe-01.webp',
      folder: 'about',
      size_bytes: 942080,
      updated_at: '2026-11-15T10:00:00Z',
      is_orphan: false,
    },
  ],
  orphans: [
    {
      path: 'covers/orfao-antigo.webp',
      folder: 'covers',
      size_bytes: 1024000,
      updated_at: '2026-10-01T10:00:00Z',
      is_orphan: true,
    },
    {
      path: 'bundles-zips/2025-Q1-L01.zip',
      folder: 'bundles-zips',
      size_bytes: 3072000,
      updated_at: '2025-01-10T10:00:00Z',
      is_orphan: true,
    },
  ],
};

describe('AdminStorageComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  const setup = async () => {
    await TestBed.configureTestingModule({
      imports: [AdminStorageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const adminApi = TestBed.inject(AdminApiService);
    adminApi.setSessionUser(ADMIN_USER);

    const toast = TestBed.inject(ToastService);
    toast.clear();

    const fixture = TestBed.createComponent(AdminStorageComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    return { fixture, httpMock, toast };
  };

  it('loads Storage inventory, displays folder KPIs and filters by folder or orphans', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne('/api/admin/storage/inventory').flush(MOCK_INVENTORY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('covers/artigo-01.webp');
    expect(el.textContent).toContain('bundles-zips/2025-Q1-L01.zip');
    expect(el.textContent).toContain('about/equipe-01.webp');

    const orphansFilter = el.querySelector('[data-testid="folder-filter-orphans"]') as HTMLButtonElement;
    orphansFilter.click();
    fixture.detectChanges();

    expect(el.textContent).not.toContain('covers/artigo-01.webp');
    expect(el.textContent).toContain('covers/orfao-antigo.webp');
    httpMock.verify();
  });

  it('requires explicit impact confirmation modal before deleting selected orphan files', async () => {
    const { fixture, httpMock, toast } = await setup();

    httpMock.expectOne('/api/admin/storage/inventory').flush(MOCK_INVENTORY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const selectAllOrphans = el.querySelector(
      '[data-testid="select-all-orphans"]',
    ) as HTMLInputElement;
    selectAllOrphans.checked = true;
    selectAllOrphans.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const openDeleteBtn = el.querySelector(
      '[data-testid="open-delete-orphans-btn"] button',
    ) as HTMLButtonElement;
    expect(openDeleteBtn).not.toBeNull();
    openDeleteBtn.click();
    fixture.detectChanges();

    const modalText = document.body.textContent ?? '';
    expect(modalText).toContain('2 arquivo(s)');
    expect(modalText).toContain('covers/orfao-antigo.webp');

    const confirmBtn = document.body.querySelector(
      '[data-testid="confirm-delete-orphans-btn"]',
    ) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const impactCheck = document.body.querySelector(
      '[data-testid="delete-orphans-ack"]',
    ) as HTMLInputElement;
    impactCheck.checked = true;
    impactCheck.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(confirmBtn.disabled).toBe(false);
    confirmBtn.click();
    fixture.detectChanges();

    const delReq = httpMock.expectOne('/api/admin/storage/delete-orphans');
    expect(delReq.request.method).toBe('POST');
    expect(delReq.request.body).toEqual({
      paths: ['covers/orfao-antigo.webp', 'bundles-zips/2025-Q1-L01.zip'],
    });
    delReq.flush({ deleted_count: 2, freed_bytes: 4096000 });

    httpMock.expectOne('/api/admin/storage/inventory').flush({
      total_bytes: 1146880,
      files: MOCK_INVENTORY.files.filter((f) => !f.is_orphan),
      orphans: [],
    });
    fixture.detectChanges();

    expect(toast.toasts().some((t) => t.tone === 'success' && t.message.includes('2'))).toBe(true);
    httpMock.verify();
  });

  it('rebuilds cache and summaries (home_summary, stats, abracos_kpis)', async () => {
    const { fixture, httpMock, toast } = await setup();

    httpMock.expectOne('/api/admin/storage/inventory').flush(MOCK_INVENTORY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const rebuildBtn = el.querySelector(
      '[data-testid="rebuild-summaries-btn"] button',
    ) as HTMLButtonElement;
    rebuildBtn.click();
    fixture.detectChanges();

    const rebuildReq = httpMock.expectOne('/api/admin/cache/rebuild-summaries');
    expect(rebuildReq.request.method).toBe('POST');
    rebuildReq.flush({
      rebuilt: true,
      summaries: ['meta/home_summary', 'meta/stats', 'meta/abracos_kpis'],
      updated_at: '2026-12-08T18:00:00Z',
    });
    fixture.detectChanges();

    expect(el.textContent).toContain('meta/home_summary');
    expect(el.textContent).toContain('meta/stats');
    expect(el.textContent).toContain('meta/abracos_kpis');
    expect(toast.toasts().some((t) => t.tone === 'success')).toBe(true);
    httpMock.verify();
  });

  it('handles folder filters, individual selection, invalidate cache and API errors', async () => {
    const { fixture, httpMock, toast } = await setup();

    httpMock
      .expectOne('/api/admin/storage/inventory')
      .flush({ detail: 'Erro' }, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.errorCode()).toBe(503);

    comp.loadInventory();
    httpMock.expectOne('/api/admin/storage/inventory').flush(MOCK_INVENTORY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const coversBtn = el.querySelector('[data-testid="folder-filter-covers"]') as HTMLButtonElement;
    coversBtn.click();
    fixture.detectChanges();
    expect(comp.filteredFiles().every((f) => f.folder === 'covers')).toBe(true);

    comp.toggleFileSelection('covers/orfao-antigo.webp');
    expect(comp.someOrphansSelected()).toBe(true);
    comp.toggleFileSelection('covers/orfao-antigo.webp');
    expect(comp.selectedPaths()).toHaveLength(0);

    comp.toggleSelectAllOrphans({ target: { checked: true } } as unknown as Event);
    expect(comp.allOrphansSelected()).toBe(true);
    comp.clearSelection();
    expect(comp.selectedPaths()).toHaveLength(0);

    comp.toggleFileSelection('covers/orfao-antigo.webp');
    comp.openDeleteModal();
    comp.deleteImpactAck.set(true);
    comp.confirmDeleteOrphans();
    httpMock
      .expectOne('/api/admin/storage/delete-orphans')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    comp.onInvalidateCache();
    httpMock.expectOne('/api/admin/cache/invalidate').flush({ invalidated: true });

    comp.onInvalidateCache();
    httpMock
      .expectOne('/api/admin/cache/invalidate')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    comp.onRebuildSummaries();
    httpMock
      .expectOne('/api/admin/cache/rebuild-summaries')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    expect(comp.formatBytes(0)).toBe('0 B');
    expect(toast.toasts().some((t) => t.tone === 'danger')).toBe(true);
    httpMock.verify();
  });

  it('renders a single bulk bar inside data-table and filters files by search query', async () => {
    const { fixture, httpMock } = await setup();
    httpMock.expectOne('/api/admin/storage/inventory').flush(MOCK_INVENTORY);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    comp.searchQuery.set('equipe-01');
    fixture.detectChanges();
    expect(comp.filteredFiles().map((f) => f.path)).toEqual(['about/equipe-01.webp']);

    comp.searchQuery.set('');
    comp.toggleFileSelection('covers/orfao-antigo.webp');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('[data-part="bulk"]').length).toBe(1);
    expect(host.querySelectorAll('[data-testid="open-delete-orphans-btn"]').length).toBe(1);
    httpMock.verify();
  });

  it('renders page header and an icon on each cache action', async () => {
    const { fixture, httpMock } = await setup();
    httpMock.expectOne('/api/admin/storage/inventory').flush(MOCK_INVENTORY);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('lmd-page-header')).not.toBeNull();
    expect(host.querySelector('[data-testid="invalidate-cache-btn"] lmd-icon')).not.toBeNull();
    expect(host.querySelector('[data-testid="rebuild-summaries-btn"] lmd-icon')).not.toBeNull();
    httpMock.verify();
  });
});

