import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TeenBaseItem } from '../../core/services/teen-bases.service';
import { ToastService } from '../../shared/ui';
import { AdminApiService, AdminHugRequestItem, AdminSessionUser } from '../admin-api.service';
import { AdminAbracosComponent } from './admin-abracos.component';

const ADMIN_USER: AdminSessionUser = {
  uid: 'admin-1',
  role: 'admin',
  authenticated: true,
};

const EDITOR_USER: AdminSessionUser = {
  uid: 'editor-1',
  role: 'editor',
  authenticated: true,
};

const MOCK_BASES: TeenBaseItem[] = [
  {
    id: 'base-1',
    name: 'Base Alfa',
    church_or_district: 'IASD Central',
    city: 'Campinas',
    state_code: 'SP',
    country_code: 'BR',
    hugs_count: 14,
    first_hug_at: '2025-01-10T10:00:00Z',
    last_hug_at: '2026-10-01T10:00:00Z',
  },
  {
    id: 'base-2',
    name: 'Base Alfa Duplicada',
    church_or_district: 'IASD Central Campinas',
    city: 'Campinas',
    state_code: 'SP',
    country_code: 'BR',
    hugs_count: 3,
    first_hug_at: '2024-11-05T10:00:00Z',
    last_hug_at: '2026-09-01T10:00:00Z',
  },
];

const MOCK_REQUESTS: AdminHugRequestItem[] = [
  {
    id: 'req-1',
    base_name: 'Base Ômega',
    church_or_district: 'IASD Boa Vista',
    city: 'Curitiba',
    state_code: 'PR',
    country_code: 'BR',
    message: 'Mandem um abraço para os nossos adolescentes!',
    status: 'pending',
    created_at: '2026-12-01T15:00:00Z',
  },
];

describe('AdminAbracosComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  const setup = async (user: AdminSessionUser = ADMIN_USER) => {
    await TestBed.configureTestingModule({
      imports: [AdminAbracosComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const adminApi = TestBed.inject(AdminApiService);
    adminApi.setSessionUser(user);

    const toast = TestBed.inject(ToastService);
    toast.clear();

    const fixture = TestBed.createComponent(AdminAbracosComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    return { fixture, httpMock, adminApi, toast };
  };

  it('loads teen bases and pending hug requests, and increments +1 via autocomplete', async () => {
    const { fixture, httpMock, toast } = await setup(EDITOR_USER);

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
    httpMock
      .expectOne((r) => r.url === '/api/admin/hug-requests' && r.params.get('status') === 'pending')
      .flush({ items: MOCK_REQUESTS });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="admin-import-panel"]')).toBeNull();
    expect(el.querySelector('[data-testid="admin-merge-panel"]')).toBeNull();

    const acInput = el.querySelector('[data-testid="autocomplete-base-input"]') as HTMLInputElement;
    acInput.value = 'Alfa';
    acInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const incBtn = el.querySelector('[data-testid="quick-inc-base-1"]') as HTMLButtonElement;
    expect(incBtn).not.toBeNull();
    incBtn.click();
    fixture.detectChanges();

    const incReq = httpMock.expectOne('/api/admin/teen-bases/base-1/increment');
    expect(incReq.request.method).toBe('POST');
    expect(incReq.request.body).toEqual({ delta: 1 });
    incReq.flush({ ...MOCK_BASES[0], hugs_count: 15 });
    fixture.detectChanges();

    expect(el.textContent).toContain('15');
    expect(toast.toasts().some((t) => t.tone === 'success')).toBe(true);
    httpMock.verify();
  });

  it('copies request script to clipboard and marks as used or archived', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { fixture, httpMock, toast } = await setup(EDITOR_USER);

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
    httpMock.expectOne((r) => r.url === '/api/admin/hug-requests').flush({ items: MOCK_REQUESTS });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const copyBtn = el.querySelector('[data-testid="copy-script-req-1"]') as HTMLButtonElement;
    copyBtn.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain('Base Ômega');
    expect(toast.toasts().some((t) => t.message.includes('roteiro'))).toBe(true);

    const markUsedBtn = el.querySelector('[data-testid="mark-used-req-1"]') as HTMLButtonElement;
    markUsedBtn.click();
    fixture.detectChanges();

    const patchReq = httpMock.expectOne('/api/admin/hug-requests/req-1');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ status: 'used' });
    patchReq.flush({ ...MOCK_REQUESTS[0], status: 'used' });
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="hug-request-req-1"]')).toBeNull();
    httpMock.verify();
  });

  it('supports admin CSV/JSON batch import with conflict preview', async () => {
    const { fixture, httpMock, toast } = await setup(ADMIN_USER);

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
    httpMock.expectOne((r) => r.url === '/api/admin/hug-requests').flush({ items: MOCK_REQUESTS });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const textarea = el.querySelector('[data-testid="import-content-input"]') as HTMLTextAreaElement;
    textarea.value = 'name,church_or_district,city,state_code,country_code,hugs_count\nBase Nova,IASD Sul,Curitiba,PR,BR,2';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const previewBtn = el.querySelector(
      '[data-testid="preview-import-btn"] button',
    ) as HTMLButtonElement;
    previewBtn.click();
    fixture.detectChanges();

    const dryRunReq = httpMock.expectOne('/api/admin/teen-bases/import');
    expect(dryRunReq.request.method).toBe('POST');
    expect(dryRunReq.request.body).toEqual({
      csv_content:
        'name,church_or_district,city,state_code,country_code,hugs_count\nBase Nova,IASD Sul,Curitiba,PR,BR,2',
      dry_run: true,
    });
    dryRunReq.flush({
      imported_count: 1,
      created_count: 1,
      updated_count: 0,
      batches: 1,
      dry_run: true,
      conflicts: ['Base Alfa (br|sp|campinas|base alfa) já existe — será atualizada'],
    });
    fixture.detectChanges();

    expect(el.textContent).toContain('Base Alfa (br|sp|campinas|base alfa) já existe');
    expect(el.textContent).toContain('1 lote(s)');

    const commitBtn = el.querySelector(
      '[data-testid="commit-import-btn"] button',
    ) as HTMLButtonElement;
    commitBtn.click();
    fixture.detectChanges();

    const importReq = httpMock.expectOne('/api/admin/teen-bases/import');
    expect(importReq.request.body).toEqual({
      csv_content:
        'name,church_or_district,city,state_code,country_code,hugs_count\nBase Nova,IASD Sul,Curitiba,PR,BR,2',
      dry_run: false,
    });
    importReq.flush({
      imported_count: 1,
      created_count: 1,
      updated_count: 0,
      batches: 1,
      dry_run: false,
      conflicts: [],
    });

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
    fixture.detectChanges();

    expect(toast.toasts().some((t) => t.tone === 'success')).toBe(true);
    httpMock.verify();
  });

  it('enforces explicit protective friction modal before merging duplicate bases', async () => {
    const { fixture, httpMock, toast } = await setup(ADMIN_USER);

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
    httpMock.expectOne((r) => r.url === '/api/admin/hug-requests').flush({ items: MOCK_REQUESTS });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const pickMergeOpt = (testId: string, match: string): void => {
      const host = el.querySelector(`lmd-select[data-testid="${testId}"]`) as HTMLElement;
      (host.querySelector('button[role="combobox"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      const opt = Array.from(host.querySelectorAll('[role="option"]')).find((o) =>
        o.textContent?.includes(match),
      ) as HTMLButtonElement;
      opt.click();
      fixture.detectChanges();
    };

    pickMergeOpt('merge-source-select', 'Base Alfa Duplicada');
    pickMergeOpt('merge-target-select', 'Base Alfa');

    const openMergeBtn = el.querySelector(
      '[data-testid="open-merge-modal-btn"] button',
    ) as HTMLButtonElement;
    openMergeBtn.click();
    fixture.detectChanges();

    const confirmBtn = document.body.querySelector(
      '[data-testid="confirm-merge-btn"]',
    ) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const ackCheck = document.body.querySelector(
      '[data-testid="merge-ack-checkbox"]',
    ) as HTMLInputElement;
    ackCheck.checked = true;
    ackCheck.dispatchEvent(new Event('change'));

    const phraseInput = document.body.querySelector(
      '[data-testid="merge-phrase-input"]',
    ) as HTMLInputElement;
    phraseInput.value = 'MESCLAR';
    phraseInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(confirmBtn.disabled).toBe(false);
    confirmBtn.click();
    fixture.detectChanges();

    const mergeReq = httpMock.expectOne('/api/admin/teen-bases/merge');
    expect(mergeReq.request.method).toBe('POST');
    expect(mergeReq.request.body).toEqual({ source_id: 'base-2', target_id: 'base-1' });
    mergeReq.flush({ ...MOCK_BASES[0], hugs_count: 17 });

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({
      items: [{ ...MOCK_BASES[0], hugs_count: 17 }],
    });
    fixture.detectChanges();

    expect(toast.toasts().some((t) => t.tone === 'success')).toBe(true);
    httpMock.verify();
  });

  it('handles archive, status tabs, import formats/files and error paths', async () => {
    const { fixture, httpMock, toast } = await setup(ADMIN_USER);

    httpMock
      .expectOne((r) => r.url === '/api/admin/teen-bases')
      .flush({ detail: 'Fail' }, { status: 503, statusText: 'Service Unavailable' });
    httpMock
      .expectOne((r) => r.url === '/api/admin/hug-requests')
      .flush({ detail: 'Fail' }, { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('503');

    const comp = fixture.componentInstance;
    comp.loadBases();
    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });

    comp.onRequestStatusChange('archived');
    httpMock
      .expectOne(
        (r) => r.url === '/api/admin/hug-requests' && r.params.get('status') === 'archived',
      )
      .flush({ items: [{ ...MOCK_REQUESTS[0], status: 'archived' }] });
    fixture.detectChanges();

    comp.incrementBase(MOCK_BASES[0]);
    httpMock
      .expectOne('/api/admin/teen-bases/base-1/increment')
      .flush({ detail: 'Fail' }, { status: 500, statusText: 'Error' });

    comp.updateRequestStatus(MOCK_REQUESTS[0], 'archived');
    httpMock
      .expectOne('/api/admin/hug-requests/req-1')
      .flush({ detail: 'Fail' }, { status: 500, statusText: 'Error' });

    comp.onImportFormatChange({ target: { value: 'json' } } as unknown as Event);
    expect(comp.importFormat()).toBe('json');

    comp.onImportContentInput({ target: { value: '[{"name":"A"}]' } } as unknown as Event);
    comp.runImport(false);
    httpMock
      .expectOne('/api/admin/teen-bases/import')
      .flush({ detail: 'Fail' }, { status: 400, statusText: 'Bad Request' });

    comp.onMergeSourceChange({ target: { value: 'base-1' } } as unknown as Event);
    comp.onMergeTargetChange({ target: { value: 'base-1' } } as unknown as Event);
    expect(comp.mergeSameBaseError()).toBe(true);

    comp.onMergeTargetChange({ target: { value: 'base-2' } } as unknown as Event);
    comp.openMergeModal();
    comp.mergeAck.set(true);
    comp.mergePhrase.set('MESCLAR');
    comp.confirmMerge();
    httpMock
      .expectOne('/api/admin/teen-bases/merge')
      .flush({ detail: 'Fail' }, { status: 500, statusText: 'Error' });

    expect(comp.formatDate(null)).toBe('—');
    expect(comp.formatDate('bad')).toBe('bad');
    expect(toast.toasts().some((t) => t.tone === 'danger')).toBe(true);
    httpMock.verify();
  });

  describe('ranking em tabela e pílulas de status', () => {
    it('renders bases ranking in a data table', async () => {
      const { fixture, httpMock } = await setup(EDITOR_USER);
      httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
      httpMock
        .expectOne((r) => r.url === '/api/admin/hug-requests' && r.params.get('status') === 'pending')
        .flush({ items: MOCK_REQUESTS });
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('lmd-data-table [data-testid="quick-inc-base-1"]')).not.toBeNull();
      httpMock.verify();
    });

    it('renders hug requests with status pills', async () => {
      const { fixture, httpMock } = await setup(EDITOR_USER);
      httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
      httpMock
        .expectOne((r) => r.url === '/api/admin/hug-requests' && r.params.get('status') === 'pending')
        .flush({ items: MOCK_REQUESTS });
      fixture.detectChanges();

      const pill = (fixture.nativeElement as HTMLElement).querySelector('lmd-status-pill');
      expect(pill?.textContent?.trim()).toBe('Pendente');
      httpMock.verify();
    });

    it('shows an error state with retry when the hug request queue fails to load', async () => {
      const { fixture, httpMock } = await setup(EDITOR_USER);
      httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
      httpMock
        .expectOne((r) => r.url === '/api/admin/hug-requests' && r.params.get('status') === 'pending')
        .flush({ detail: 'boom' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[role="alert"]')).not.toBeNull();
      expect(host.textContent).not.toContain('Nenhum pedido nesta fila');
      httpMock.verify();
    });

    it('register +1 from the ranking table still calls the increment endpoint', async () => {
      const { fixture, httpMock } = await setup(EDITOR_USER);
      httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
      httpMock
        .expectOne((r) => r.url === '/api/admin/hug-requests' && r.params.get('status') === 'pending')
        .flush({ items: MOCK_REQUESTS });
      fixture.detectChanges();

      const btn = (fixture.nativeElement as HTMLElement).querySelector(
        'lmd-data-table [data-testid="quick-inc-base-1"]',
      ) as HTMLButtonElement;
      btn.click();

      const req = httpMock.expectOne('/api/admin/teen-bases/base-1/increment');
      expect(req.request.body).toEqual({ delta: 1 });
      req.flush({ ...MOCK_BASES[0], hugs_count: 15 });
      httpMock.verify();
    });
  });

  it('shows a truncation hint when more than 12 bases match the filter', async () => {
    const { fixture, httpMock } = await setup(EDITOR_USER);
    const manyBases: TeenBaseItem[] = Array.from({ length: 15 }, (_, idx) => ({
      id: `base-${idx + 1}`,
      name: `Base ${idx + 1}`,
      church_or_district: 'IASD Central',
      city: 'São Paulo',
      state_code: 'SP',
      country_code: 'BR',
      hugs_count: idx + 1,
    }));

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: manyBases });
    httpMock
      .expectOne((r) => r.url === '/api/admin/hug-requests' && r.params.get('status') === 'pending')
      .flush({ items: [] });
    fixture.detectChanges();

    const hint = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="bases-truncation-hint"]');
    expect(hint?.textContent).toContain('Mostrando 12 de 15 bases');
    httpMock.verify();
  });

  it('renders the page title through the shared lmd-page-header', async () => {
    const { fixture } = await setup();
    fixture.detectChanges();

    const heading = (fixture.nativeElement as HTMLElement).querySelector('lmd-page-header h1#admin-abracos-heading');
    expect(heading?.textContent?.trim()).toBe('Gestão de Abraços & Bases Teen');
  });

  it('allows admin to manually register a new Teen Base with validated fields', async () => {
    const { fixture, httpMock, toast } = await setup(ADMIN_USER);

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
    httpMock.expectOne((r) => r.url === '/api/admin/hug-requests').flush({ items: MOCK_REQUESTS });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const openBtn = el.querySelector(
      '[data-testid="open-create-base-modal-btn"] button',
    ) as HTMLButtonElement;
    expect(openBtn).not.toBeNull();
    openBtn.click();
    fixture.detectChanges();

    const form = document.body.querySelector('[data-testid="create-base-form"]') as HTMLFormElement;
    expect(form).not.toBeNull();

    // Empty submit -> inline validation error
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(document.body.querySelector('[data-testid="create-base-error"]')?.textContent).toContain(
      'Informe o nome da Base Teen',
    );

    // Fill valid BR Teen Base
    const comp = fixture.componentInstance;
    comp.createBaseName.set('Base Esquadrão em Ação');
    comp.createBaseChurch.set('Igreja de Abaeté');
    comp.createBaseCity.set('Salvador');
    comp.createBaseCountry.set('BR');
    comp.createBaseState.set('BA');
    comp.createBaseHugs.set(5);
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const importReq = httpMock.expectOne('/api/admin/teen-bases/import');
    expect(importReq.request.method).toBe('POST');
    expect(importReq.request.body).toEqual({
      items: [
        {
          name: 'Base Esquadrão em Ação',
          church_or_district: 'Igreja de Abaeté',
          city: 'Salvador',
          state_code: 'BA',
          country_code: 'BR',
          hugs_count: 5,
          is_active: true,
        },
      ],
      dry_run: false,
    });
    importReq.flush({
      imported_count: 1,
      created_count: 1,
      updated_count: 0,
      batches: 1,
      dry_run: false,
      conflicts: [],
    });

    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: MOCK_BASES });
    fixture.detectChanges();

    expect(comp.createBaseModalOpen()).toBe(false);
    expect(toast.toasts().some((t) => t.tone === 'success')).toBe(true);
    httpMock.verify();
  });
});
