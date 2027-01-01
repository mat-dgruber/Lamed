import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BundleDetail, BundleSummary } from '../../core/services/bundle.service';
import { AdminApiService, AdminRole, ImportDriveFolderResponse } from '../admin-api.service';
import { AdminBundlesComponent } from './admin-bundles.component';

const MOCK_BUNDLES: BundleSummary[] = [
  {
    id: 'bundle-2026-q4-l10',
    title: 'Lição 10 — Esperança na Tempestade',
    description: 'Kit semanal completo.',
    week_number: 10,
    year: 2026,
    quarter: 4,
    lesson_key: '2026-Q4-L10',
    author: 'Equipe Lamed',
    zip_url: 'https://storage.googleapis.com/lamed/bundles-zips/2026-Q4-L10.zip',
    resource_types: ['pdf', 'slides'],
    is_active: true,
    published_at: '2026-12-05T10:00:00Z',
  },
  {
    id: 'bundle-2026-q4-l11',
    title: 'Lição 11 — Rascunho',
    description: 'Em preparação.',
    week_number: 11,
    year: 2026,
    quarter: 4,
    lesson_key: '2026-Q4-L11',
    zip_url: null,
    resource_types: ['pdf'],
    is_active: false,
    published_at: '2026-12-08T10:00:00Z',
  },
];

const MOCK_DETAIL: BundleDetail = {
  ...MOCK_BUNDLES[0],
  resources: [{ title: 'Guia PDF', type: 'pdf', url: 'https://drive.google.com/file/d/abc/view' }],
};

describe('AdminBundlesComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup(options?: { role?: AdminRole; routeId?: string; queryParams?: Record<string, string> }) {
    const roleSig = signal<AdminRole>(options?.role ?? 'admin');
    const adminApiMock = {
      isAdmin: () => roleSig() === 'admin',
      listBundles: vi.fn().mockReturnValue(of({ items: MOCK_BUNDLES, total: 2 })),
      getBundle: vi.fn().mockReturnValue(of(MOCK_DETAIL)),
      createBundle: vi.fn().mockImplementation((payload) => of({ id: 'bundle-new', ...payload })),
      updateBundle: vi
        .fn()
        .mockImplementation((id, payload) => of({ id, ...payload })),
      toggleBundleStatus: vi
        .fn()
        .mockImplementation((id, isActive) => of({ ...MOCK_BUNDLES[0], id, is_active: isActive })),
      deleteBundle: vi.fn().mockReturnValue(of(undefined)),
      importDriveFolder: vi.fn().mockReturnValue(
        of({
          draft: {
            title: 'Lição 12 — Pasta Mágica',
            description: 'Importada do Drive',
            lesson_key: '2026-Q4-L12',
            year: 2026,
            quarter: 4,
            week_number: 12,
            zip_url: 'https://storage.googleapis.com/lamed/bundles-zips/2026-Q4-L12.zip',
            zip_status: 'ready',
            zip_size_bytes: 3145728,
            resource_types: ['pdf', 'slides', 'infografico'],
            resources: [
              { title: 'Slides', type: 'slides', url: 'https://drive.google.com/file/d/123/view' },
            ],
          },
          warnings: ['Arquivo video.mp4 ignorado no ZIP (mantido apenas como link).'],
        } satisfies ImportDriveFolderResponse),
      ),
      regenerateBundleZip: vi.fn().mockReturnValue(
        of({
          ...MOCK_DETAIL,
          zip_url: 'https://storage.googleapis.com/lamed/bundles-zips/2026-Q4-L10.zip?v=2',
        }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [AdminBundlesComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap(options?.routeId ? { id: options.routeId } : {}),
              queryParams: options?.queryParams ?? {},
              url: [],
            },
          },
        },
        { provide: AdminApiService, useValue: adminApiMock },
      ],
    });

    const fixture: ComponentFixture<AdminBundlesComponent> =
      TestBed.createComponent(AdminBundlesComponent);
    fixture.detectChanges();
    return { fixture, adminApiMock };
  }

  it('lists bundles with ZIP status badges, quick toggle and regenerate ZIP action', () => {
    const { fixture, adminApiMock } = setup({ role: 'admin' });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Lição 10 — Esperança na Tempestade');
    expect(host.textContent).toContain('ZIP Pronto');
    expect(host.textContent).toContain('Sem ZIP');

    fixture.componentInstance.onRegenerateZip(MOCK_BUNDLES[0]);
    expect(adminApiMock.regenerateBundleZip).toHaveBeenCalledWith('bundle-2026-q4-l10');

    fixture.componentInstance.onToggleStatus(MOCK_BUNDLES[0]);
    expect(adminApiMock.toggleBundleStatus).toHaveBeenCalledWith('bundle-2026-q4-l10', false);
  });

  it('imports Drive folder via Pasta Mágica, shows Storage ZIP status and fills draft form', () => {
    const { fixture, adminApiMock } = setup({ queryParams: { importDrive: '1' } });
    const comp = fixture.componentInstance;

    expect(comp.mode()).toBe('form');
    comp.driveFolderInput.set('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQr');
    comp.driveLessonKeyInput.set('2026-Q4-L12');
    comp.onImportDriveFolder();
    fixture.detectChanges();

    expect(adminApiMock.importDriveFolder).toHaveBeenCalledWith({
      folder_id_or_url: 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQr',
      lesson_key: '2026-Q4-L12',
      vertical: 'adolescentes',
    });
    expect(comp.form().title).toBe('Lição 12 — Pasta Mágica');
    expect(comp.form().is_active).toBe(false);
    expect(comp.driveZipStatus()).toBe('ready');

    const hostText = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(hostText).toContain('ZIP Pronto no Storage');
    expect(hostText).toContain('3,00 MB');
    expect(hostText).toContain('video.mp4 ignorado');

    comp.onSaveBundle();
    expect(adminApiMock.createBundle).toHaveBeenCalledTimes(1);
  });

  it('opens safe delete modal only for admin role and requires confirmation text EXCLUIR', () => {
    const editorCtx = setup({ role: 'editor' });
    expect((editorCtx.fixture.nativeElement as HTMLElement).textContent).not.toContain('Excluir');

    TestBed.resetTestingModule();

    const adminCtx = setup({ role: 'admin' });
    adminCtx.fixture.componentInstance.openDeleteModal(MOCK_BUNDLES[0]);
    adminCtx.fixture.detectChanges();

    expect(adminCtx.fixture.componentInstance.deleteModalOpen()).toBe(true);
    expect(adminCtx.fixture.componentInstance.canConfirmDelete()).toBe(false);

    adminCtx.fixture.componentInstance.deleteConfirmationText.set('EXCLUIR');
    adminCtx.fixture.detectChanges();
    expect(adminCtx.fixture.componentInstance.canConfirmDelete()).toBe(true);

    adminCtx.fixture.componentInstance.confirmDelete();
    expect(adminCtx.adminApiMock.deleteBundle).toHaveBeenCalledWith('bundle-2026-q4-l10');
  });

  it('supports editing bundles, managing resources, filtering and Drive validation', () => {
    const { fixture, adminApiMock } = setup({ role: 'admin', routeId: 'bundle-2026-q4-l10' });
    const comp = fixture.componentInstance;

    expect(adminApiMock.getBundle).toHaveBeenCalledWith('bundle-2026-q4-l10');
    expect(comp.mode()).toBe('form');
    expect(comp.form().resources.length).toBe(1);

    comp.addResource();
    comp.updateResource(1, 'title', 'Mapa Mental');
    comp.updateResource(1, 'url', 'https://drive.google.com/file/d/xyz/view');
    expect(comp.form().resources.length).toBe(2);

    comp.onSaveBundle();
    expect(adminApiMock.updateBundle).toHaveBeenCalledWith(
      'bundle-2026-q4-l10',
      expect.objectContaining({ title: 'Lição 10 — Esperança na Tempestade' }),
    );

    comp.removeResource(0);
    expect(comp.form().resources.length).toBe(1);

    comp.setStatusFilter('draft');
    expect(comp.visibleBundles().every((b) => !b.is_active)).toBe(true);
    comp.onSearchChange('Esperança');
    expect(adminApiMock.listBundles).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'Esperança' }),
    );

    comp.openCreateForm();
    comp.driveFolderInput.set('folder-123');
    comp.driveLessonKeyInput.set('invalid-key');
    comp.onImportDriveFolder();
    expect(adminApiMock.importDriveFolder).not.toHaveBeenCalled();

    comp.driveFolderInput.set('');
    comp.onImportDriveFolder();
    expect(adminApiMock.importDriveFolder).not.toHaveBeenCalled();

    comp.onSaveBundle();
    expect(adminApiMock.createBundle).toHaveBeenCalledTimes(0);

    comp.backToList();
    expect(comp.mode()).toBe('list');

    adminApiMock.listBundles.mockReturnValueOnce(throwError(() => new Error('500')));
    comp.loadBundles();
    expect(comp.viewState()).toBe('error');

    adminApiMock.listBundles.mockReturnValueOnce(of({ items: [], total: 0 }));
    comp.loadBundles();
    expect(comp.viewState()).toBe('empty');

    adminApiMock.importDriveFolder.mockReturnValueOnce(throwError(() => new Error('413')));
    comp.openCreateForm();
    comp.driveFolderInput.set('folder-1234567890');
    comp.driveLessonKeyInput.set('2026-Q4-L10');
    comp.onImportDriveFolder();
    expect(comp.driveZipStatus()).toBe('error');

    adminApiMock.getBundle.mockReturnValueOnce(throwError(() => new Error('404')));
    comp.openEditForm('missing');
    expect(comp.mode()).toBe('list');

    adminApiMock.regenerateBundleZip.mockReturnValueOnce(throwError(() => new Error('500')));
    comp.onRegenerateZip(MOCK_BUNDLES[0]);
    expect(comp.regeneratingId()).toBeNull();
  });

  describe('lista e formulário refinados', () => {
    it('keeps grouped rows with group headers not counted in the footer', () => {
      const { fixture } = setup({ role: 'admin' });
      fixture.detectChanges();

      const footer = (fixture.nativeElement as HTMLElement).querySelector('[data-part="footer"]');
      expect(footer?.textContent).toContain('1–2 de 2');
      expect(fixture.nativeElement.textContent).toContain('2026 · T4');
    });

    it('shows status filters with counts', () => {
      const { fixture } = setup({ role: 'admin' });
      fixture.detectChanges();

      const group = (fixture.nativeElement as HTMLElement).querySelector(
        '[role="group"][aria-label="Filtrar por status"]',
      ) as HTMLElement;
      expect(group.textContent).toContain('Todos 2');
      expect(group.textContent).toContain('Ativos 1');
      expect(group.textContent).toContain('Rascunhos 1');
    });

    it('bulk deactivate reports partial failures and retry reruns only failed', async () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      adminApiMock.toggleBundleStatus.mockImplementation((id: string, isActive: boolean) =>
        id === 'bundle-2026-q4-l11'
          ? throwError(() => new Error('falhou'))
          : of({ ...MOCK_BUNDLES[0], id, is_active: isActive }),
      );
      const ids = ['bundle-2026-q4-l10', 'bundle-2026-q4-l11'];

      await fixture.componentInstance.bulkSetActive(false, ids);
      expect(fixture.componentInstance.bulkResult()?.failed.map((f) => f.id)).toEqual([
        'bundle-2026-q4-l11',
      ]);

      adminApiMock.toggleBundleStatus.mockClear();
      adminApiMock.toggleBundleStatus.mockImplementation((id: string, isActive: boolean) =>
        of({ ...MOCK_BUNDLES[1], id, is_active: isActive }),
      );
      await fixture.componentInstance.retryFailedBulk();

      expect(adminApiMock.toggleBundleStatus).toHaveBeenCalledTimes(1);
      expect(adminApiMock.toggleBundleStatus).toHaveBeenCalledWith('bundle-2026-q4-l11', false);
    });

    it('renders the form inside lmd-form-layout with a section nav including danger zone', () => {
      const { fixture } = setup({ role: 'admin' });
      fixture.componentInstance.openCreateForm();
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('lmd-form-layout')).not.toBeNull();
      expect(host.querySelector('nav[aria-label="Seções do formulário"] a[href="#recursos"]')).not.toBeNull();
      expect(host.querySelector('nav[aria-label="Seções do formulário"] a[href="#perigo"]')).not.toBeNull();
    });

    it('asks before discarding unsaved changes when leaving form', () => {
      const { fixture } = setup({ role: 'admin' });
      const comp = fixture.componentInstance;
      comp.openCreateForm();
      comp.patchForm('title', 'Alterado');
      fixture.detectChanges();

      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      comp.requestBackToList();
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(comp.mode()).toBe('form');

      confirmSpy.mockReturnValue(true);
      comp.requestBackToList();
      expect(comp.mode()).toBe('list');
    });

    it('does not submit the form when pressing Enter in single-line fields', () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      const comp = fixture.componentInstance;
      comp.openCreateForm();
      comp.patchForm('title', 'Material Teste');
      comp.patchForm('description', 'Descrição');
      fixture.detectChanges();

      const titleInput = (fixture.nativeElement as HTMLElement).querySelector(
        '#bundle-title',
      ) as HTMLInputElement;
      const ev = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
      titleInput.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
      expect(adminApiMock.createBundle).not.toHaveBeenCalled();
    });
  });

  it('blocks saving when lesson_key has an invalid format', () => {
    const { fixture, adminApiMock } = setup({ queryParams: { action: 'new' } });
    const comp = fixture.componentInstance;
    comp.patchForm('title', 'Lição Teste');
    comp.patchForm('description', 'Descrição válida');
    comp.patchForm('lesson_key', '2026-Q9-INVALID');

    comp.onSaveBundle();
    expect(adminApiMock.createBundle).not.toHaveBeenCalled();

    comp.patchForm('lesson_key', '2026-Q4-L12');
    comp.onSaveBundle();
    expect(adminApiMock.createBundle).toHaveBeenCalledTimes(1);
  });

  it('renders the page title through the shared lmd-page-header', () => {
    const { fixture } = setup();
    fixture.detectChanges();

    const heading = (fixture.nativeElement as HTMLElement).querySelector('lmd-page-header h1');
    expect(heading?.textContent?.trim()).toBe('Materiais da Semana');
  });

  it('supports vertical filter (Todas | Adolescentes | Exploradores), discrete badge, drive-import vertical, and form selector', () => {
    const { fixture, adminApiMock } = setup({ role: 'admin' });
    adminApiMock.listBundles.mockReturnValue(
      of({
        items: [
          { ...MOCK_BUNDLES[0], vertical: 'adolescentes' },
          { ...MOCK_BUNDLES[1], vertical: 'exploradores' },
        ],
        total: 2,
      }),
    );
    fixture.componentInstance.loadBundles();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const verticalGroup = host.querySelector(
      '[role="group"][aria-label="Filtrar por vertical"]',
    ) as HTMLElement;
    expect(verticalGroup).not.toBeNull();
    expect(verticalGroup.textContent).toContain('Todas');
    expect(verticalGroup.textContent).toContain('Adolescentes');
    expect(verticalGroup.textContent).toContain('Exploradores');

    const expBtn = Array.from(verticalGroup.querySelectorAll('button')).find((b) =>
      b.textContent?.trim().includes('Exploradores'),
    ) as HTMLButtonElement;
    expBtn.click();
    expect(adminApiMock.listBundles).toHaveBeenCalledWith(
      expect.objectContaining({ vertical: 'exploradores' }),
    );

    const allBtn = Array.from(verticalGroup.querySelectorAll('button')).find((b) =>
      b.textContent?.trim().includes('Todas'),
    ) as HTMLButtonElement;
    allBtn.click();
    expect(adminApiMock.listBundles.mock.calls.at(-1)?.[0]?.vertical).toBeUndefined();

    // Drive import sends selected vertical and fills draft vertical
    fixture.componentInstance.openCreateForm();
    fixture.detectChanges();
    expect(fixture.componentInstance.form().vertical).toBe('adolescentes');
    expect(fixture.componentInstance.driveVertical()).toBe('adolescentes');

    adminApiMock.importDriveFolder.mockReturnValueOnce(
      of({
        draft: {
          title: 'Kit Exploradores 01',
          description: 'Para 10-12 anos',
          lesson_key: '2026-Q4-L01',
          resource_types: ['pdf'],
          resources: [],
          vertical: 'exploradores',
        },
        warnings: [],
      } satisfies ImportDriveFolderResponse),
    );
    fixture.componentInstance.driveFolderInput.set('folder-exp-123');
    fixture.componentInstance.driveLessonKeyInput.set('2026-Q4-L01');
    fixture.componentInstance.driveVertical.set('exploradores');
    fixture.componentInstance.onImportDriveFolder();

    expect(adminApiMock.importDriveFolder).toHaveBeenCalledWith({
      folder_id_or_url: 'folder-exp-123',
      lesson_key: '2026-Q4-L01',
      vertical: 'exploradores',
    });
    expect(fixture.componentInstance.form().vertical).toBe('exploradores');

    fixture.componentInstance.onSaveBundle();
    expect(adminApiMock.createBundle).toHaveBeenCalledWith(
      expect.objectContaining({ vertical: 'exploradores' }),
    );
  });

  it('preserva título, descrição e status ativo ao importar Drive em bundle existente', async () => {
    const { fixture, adminApiMock } = await setup();
    const cmp = fixture.componentInstance;

    cmp.mode.set('form');
    cmp.form.set({
      id: 'bnd-existente',
      title: 'Título Personalizado',
      description: 'Descrição já escrita pelo editor',
      lesson_key: '2027-Q1-L01',
      vertical: 'exploradores',
      year: 2027,
      quarter: 1,
      week_number: 1,
      author: 'Equipe Lamed',
      video_id: 'kaIhCkKNDOA',
      thumbnail_url: 'https://example.com/thumb.jpg',
      zip_url: '',
      article_content: '',
      resource_types: [],
      resources: [],
      is_active: true,
    });
    cmp.driveFolderInput.set('folder-exp-123');
    cmp.driveLessonKeyInput.set('2027-Q1-L01');
    cmp.driveVertical.set('exploradores');

    adminApiMock.importDriveFolder.mockReturnValueOnce(
      of({
        draft: {
          title: 'Lição 2027-Q1-L01',
          description: 'Pacote semanal importado do Google Drive.',
          lesson_key: '2027-Q1-L01',
          zip_url: 'https://storage.example/new.zip',
          resource_types: ['pdf'],
          resources: [{ title: 'Guia PDF', type: 'pdf', url: 'https://drive.google.com/file/d/abc/view' }],
          vertical: 'exploradores',
          is_active: false,
        },
        warnings: [],
      } satisfies ImportDriveFolderResponse),
    );

    cmp.onImportDriveFolder();

    expect(cmp.form().title).toBe('Título Personalizado');
    expect(cmp.form().description).toBe('Descrição já escrita pelo editor');
    expect(cmp.form().is_active).toBe(true);
    expect(cmp.form().zip_url).toBe('https://storage.example/new.zip');
    expect(cmp.form().resources.length).toBe(1);
  });

  it('regeneration from form updates zip_url, clears stale warnings and respects unsaved changes', async () => {
    const { fixture, adminApiMock } = await setup();
    const cmp = fixture.componentInstance;

    cmp.mode.set('form');
    cmp.form.set({
      id: 'bnd-1',
      title: 'Título',
      description: 'Descrição',
      lesson_key: '2027-Q1-L01',
      vertical: 'exploradores',
      year: 2027,
      quarter: 1,
      week_number: 1,
      author: 'Equipe Lamed',
      video_id: '',
      thumbnail_url: '',
      zip_url: 'https://storage.example/old.zip',
      article_content: '',
      resource_types: ['pdf'],
      resources: [{ title: 'Guia PDF', type: 'pdf', url: 'https://drive.google.com/file/d/abc/view' }],
      is_active: true,
    });
    // Mark current form state as clean
    cmp['savedSnapshot'].set(cmp['currentSnapshot']());
    cmp.driveZipSizeBytes.set(999);
    cmp.driveWarnings.set(['aviso antigo']);

    adminApiMock.regenerateBundleZip.mockReturnValueOnce(
      of({
        id: 'bnd-1',
        title: 'Título',
        description: 'Descrição',
        lesson_key: '2027-Q1-L01',
        vertical: 'exploradores',
        year: 2027,
        quarter: 1,
        week_number: 1,
        author: 'Equipe Lamed',
        video_id: null,
        thumbnail_url: null,
        zip_url: 'https://storage.example/regenerated.zip',
        article_content: '',
        resource_types: ['pdf'],
        resources: [{ title: 'Guia PDF', type: 'pdf', url: 'https://drive.google.com/file/d/abc/view' }],
        resources_count: 1,
        published_at: '',
        is_active: true,
      }),
    );

    cmp.onRegenerateZipFromForm();

    expect(cmp.form().zip_url).toBe('https://storage.example/regenerated.zip');
    expect(cmp.driveZipSizeBytes()).toBeNull();
    expect(cmp.driveWarnings()).toEqual([]);
    expect(cmp.hasUnsavedChanges()).toBe(false);

    // Dirty form blocks regeneration until saved
    cmp.patchForm('title', 'Alterado sem salvar');
    adminApiMock.regenerateBundleZip.mockClear();
    cmp.onRegenerateZipFromForm();
    expect(adminApiMock.regenerateBundleZip).not.toHaveBeenCalled();
  });
});
