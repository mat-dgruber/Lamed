import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArticleDetail, ArticleSummary } from '../../core/services/article.service';
import { ToastService } from '../../shared/ui';
import { AdminApiService, AdminRole } from '../admin-api.service';
import { AdminArticlesComponent } from './admin-articles.component';
import {
  buildWebpFilename,
  computeTargetDimensions,
  convertImageToWebp,
  IMAGE_WEBP_CONVERTER,
} from './image-webp.utils';

const MOCK_ARTICLES: ArticleSummary[] = [
  {
    id: 'art-1',
    title: 'Salmos 119 e a Letra Lamed',
    subtitle: 'Estrutura acróstica e devoção',
    summary: 'Estudo exegético sobre a estrofe Lamed no Salmo 119.',
    cover_image: 'https://storage.googleapis.com/lamed/covers/salmos-119.webp',
    tags: ['salmos', 'exegese'],
    author: 'Matheus Diniz',
    is_active: true,
    published_at: '2026-12-01T10:00:00Z',
    slug: 'salmos-119-lamed',
    pillar: 'exegese',
    books: ['Salmos'],
    series_id: 'serie-salmos',
    lesson_key: '2026-Q4-L10',
  },
];

const MOCK_ARTICLE_DETAIL: ArticleDetail = {
  ...MOCK_ARTICLES[0],
  content: '<h2>Introdução</h2><p>Leia Salmos 119:89 e <strong>medite</strong>.</p>',
  highlights: ['Tua palavra permanece para sempre nos céus.'],
};

describe('image-webp.utils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes proportional downscale dimensions without upscaling smaller images', () => {
    expect(computeTargetDimensions(3200, 1800, 1600, 900)).toEqual({ width: 1600, height: 900 });
    expect(computeTargetDimensions(2400, 2400, 1600, 900)).toEqual({ width: 900, height: 900 });
    expect(computeTargetDimensions(800, 600, 1600, 900)).toEqual({ width: 800, height: 600 });
    expect(computeTargetDimensions(0, 0, 1600, 900)).toEqual({ width: 1600, height: 900 });
    expect(buildWebpFilename('Ação & Fé.JPG')).toBe('acao-fe.webp');
    expect(buildWebpFilename('...')).toBe('imagem.webp');
  });

  it('rejects non-image or oversized files before attempting canvas resize', async () => {
    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(convertImageToWebp(textFile)).rejects.toThrow(/Formato de imagem inválido/);

    const hugeFile = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(hugeFile, 'size', { value: 20 * 1024 * 1024 });
    await expect(convertImageToWebp(hugeFile)).rejects.toThrow(/limite de 15 MB/);
  });

  it('resizes and encodes an image file to image/webp via Canvas', async () => {
    const toBlobMock = vi.fn((cb: BlobCallback, type?: string) => {
      expect(type).toBe('image/webp');
      cb(new Blob(['webp-data'], { type: 'image/webp' }));
    });
    const drawImageMock = vi.fn();

    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({ drawImage: drawImageMock }),
      toBlob: toBlobMock,
    } as unknown as HTMLCanvasElement;

    const fakeBitmap = {
      width: 3200,
      height: 1800,
      close: vi.fn(),
    } as unknown as ImageBitmap;

    const result = await convertImageToWebp(
      new File(['raw-png'], 'Capa Estudo.png', { type: 'image/png' }),
      {
        maxWidth: 1600,
        maxHeight: 900,
        quality: 0.85,
        decodeBitmap: async () => fakeBitmap,
        createCanvas: () => fakeCanvas,
      },
    );

    expect(fakeCanvas.width).toBe(1600);
    expect(fakeCanvas.height).toBe(900);
    expect(drawImageMock).toHaveBeenCalledTimes(1);
    expect(fakeBitmap.close).toHaveBeenCalledTimes(1);
    expect(result.filename).toBe('capa-estudo.webp');
    expect(result.blob.type).toBe('image/webp');
    expect(result.width).toBe(1600);
    expect(result.height).toBe(900);
  });
});

describe('AdminArticlesComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup(options?: { role?: AdminRole; queryParams?: Record<string, string> }) {
    const roleSig = signal<AdminRole>(options?.role ?? 'admin');
    const adminApiMock = {
      isAdmin: () => roleSig() === 'admin',
      listArticles: vi.fn().mockReturnValue(of({ items: MOCK_ARTICLES, total: 1 })),
      getArticle: vi.fn().mockReturnValue(of(MOCK_ARTICLE_DETAIL)),
      createArticle: vi.fn().mockImplementation((payload) => of({ id: 'art-new', ...payload })),
      updateArticle: vi.fn().mockImplementation((id, payload) => of({ id, ...payload })),
      toggleArticleStatus: vi
        .fn()
        .mockImplementation((id, isActive) => of({ ...MOCK_ARTICLES[0], id, is_active: isActive })),
      deleteArticle: vi.fn().mockReturnValue(of(undefined)),
      uploadCoverImage: vi.fn().mockReturnValue(
        of({
          url: 'https://storage.googleapis.com/lamed/covers/capa-nova.webp',
          path: 'covers/capa-nova.webp',
          content_type: 'image/webp',
          size_bytes: 24576,
        }),
      ),
    };

    const webpConverterMock = vi.fn().mockResolvedValue({
      blob: new Blob(['webp'], { type: 'image/webp' }),
      filename: 'capa-nova.webp',
      width: 1200,
      height: 675,
      originalSizeBytes: 500000,
      webpSizeBytes: 24576,
    });

    TestBed.configureTestingModule({
      imports: [AdminArticlesComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({}),
              queryParams: options?.queryParams ?? {},
              url: [],
            },
          },
        },
        { provide: AdminApiService, useValue: adminApiMock },
        { provide: IMAGE_WEBP_CONVERTER, useValue: webpConverterMock },
      ],
    });

    const fixture: ComponentFixture<AdminArticlesComponent> =
      TestBed.createComponent(AdminArticlesComponent);
    fixture.detectChanges();
    return { fixture, adminApiMock, webpConverterMock };
  }

  it('lists articles with pillar filter and admin-only delete modal', () => {
    const { fixture, adminApiMock } = setup({ role: 'admin' });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Salmos 119 e a Letra Lamed');
    expect(host.textContent).toContain('2026-Q4-L10');

    fixture.componentInstance.onPillarFilterChange('exegese');
    expect(adminApiMock.listArticles).toHaveBeenCalledWith(
      expect.objectContaining({ pillar: 'exegese' }),
    );

    fixture.componentInstance.openDeleteModal(MOCK_ARTICLES[0]);
    fixture.componentInstance.deleteConfirmationText.set('EXCLUIR');
    fixture.componentInstance.confirmDelete();
    expect(adminApiMock.deleteArticle).toHaveBeenCalledWith('art-1');
  });

  it('renders sanitized rich text preview, editorial fields (pillar, books, series_id, lesson_key, video_url, highlights) and Open Graph preview', () => {
    const { fixture, adminApiMock } = setup({ queryParams: { action: 'new' } });
    const comp = fixture.componentInstance;

    comp.onTitleChange('Esperança em Daniel 12');
    expect(comp.form().slug).toBe('esperanca-em-daniel-12');
    comp.patchForm('summary', 'Resumo claro para redes sociais e motores de busca.');
    comp.patchForm('pillar', 'profecias');
    comp.patchForm('series_id', 'profecias-daniel');
    comp.patchForm('lesson_key', '2026-Q4-L12');
    comp.patchForm('video_url', 'https://www.youtube.com/watch?v=abc123');
    comp.booksText.set('Daniel, Apocalipse');
    comp.highlightsInput.set('Os sábios resplandecerão como o fulgor do firmamento.');
    comp.addHighlight();
    comp.patchForm(
      'content',
      '<p>Veja Daniel 12:3</p><script>alert("xss")</script><blockquote>Firmeza</blockquote>',
    );
    comp.setEditorView('preview');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const preview = host.querySelector('lmd-article-rich-text') as HTMLElement;
    expect(preview).not.toBeNull();
    expect(preview.textContent).toContain('Daniel 12:3');
    expect(preview.innerHTML).not.toContain('<script');

    // Open Graph live preview
    const ogPreview = host.querySelector('[data-testid="og-preview"]') as HTMLElement;
    expect(ogPreview.textContent).toContain('Esperança em Daniel 12');
    expect(ogPreview.textContent).toContain('lamed148.com.br/article/esperanca-em-daniel-12');

    comp.onSaveArticle();
    expect(adminApiMock.createArticle).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Esperança em Daniel 12',
        slug: 'esperanca-em-daniel-12',
        pillar: 'profecias',
        books: ['Daniel', 'Apocalipse'],
        series_id: 'profecias-daniel',
        lesson_key: '2026-Q4-L12',
        video_url: 'https://www.youtube.com/watch?v=abc123',
        highlights: ['Os sábios resplandecerão como o fulgor do firmamento.'],
      }),
    );
  });

  it('converts selected cover image to WebP client-side before uploading to Storage', async () => {
    const { fixture, adminApiMock, webpConverterMock } = setup({ queryParams: { action: 'new' } });
    const comp = fixture.componentInstance;

    const rawFile = new File(['png-bytes'], 'capa.png', { type: 'image/png' });
    await comp.processAndUploadCover(rawFile);
    fixture.detectChanges();

    expect(webpConverterMock).toHaveBeenCalledWith(rawFile);
    expect(adminApiMock.uploadCoverImage).toHaveBeenCalledWith(
      expect.any(Blob),
      'capa-nova.webp',
      'covers',
    );
    expect(comp.form().cover_image).toBe(
      'https://storage.googleapis.com/lamed/covers/capa-nova.webp',
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1200×675 WebP');
  });

  it('supports editing existing articles, toolbar markup insertion, status toggle and highlight removal', () => {
    const { fixture, adminApiMock } = setup({ role: 'admin' });
    const comp = fixture.componentInstance;

    comp.setStatusFilter('draft');
    comp.onSearchChange('salmos');
    comp.onToggleStatus(MOCK_ARTICLES[0]);
    expect(adminApiMock.toggleArticleStatus).toHaveBeenCalledWith('art-1', false);

    comp.openEditForm('art-1');
    fixture.detectChanges();
    expect(adminApiMock.getArticle).toHaveBeenCalledWith('art-1');
    expect(comp.mode()).toBe('form');
    expect(comp.form().highlights.length).toBe(1);

    comp.wrapSelection('<strong>', '</strong>');
    expect(comp.form().content).toContain('<strong>');

    comp.removeHighlight(0);
    expect(comp.form().highlights.length).toBe(0);

    comp.onSaveArticle();
    expect(adminApiMock.updateArticle).toHaveBeenCalledWith(
      'art-1',
      expect.objectContaining({ title: 'Salmos 119 e a Letra Lamed' }),
    );
  });

  it('handles file selection input, upload errors and empty validation', async () => {
    const { fixture, adminApiMock, webpConverterMock } = setup({ queryParams: { action: 'new' } });
    const comp = fixture.componentInstance;

    comp.onSaveArticle();
    expect(adminApiMock.createArticle).not.toHaveBeenCalled();

    webpConverterMock.mockRejectedValueOnce(new Error('Canvas falhou'));
    const inputEl = document.createElement('input');
    Object.defineProperty(inputEl, 'files', {
      value: [new File(['img'], 'foto.jpg', { type: 'image/jpeg' })],
    });
    await comp.onCoverFileSelected({ target: inputEl } as unknown as Event);
    expect(comp.uploadingCover()).toBe(false);
    expect(comp.form().cover_image).toBe('');

    adminApiMock.listArticles.mockReturnValueOnce(throwError(() => new Error('500')));
    comp.loadArticles();
    expect(comp.viewState()).toBe('error');

    adminApiMock.listArticles.mockReturnValueOnce(of({ items: [], total: 0 }));
    comp.loadArticles();
    expect(comp.viewState()).toBe('empty');

    adminApiMock.toggleArticleStatus.mockReturnValueOnce(throwError(() => new Error('500')));
    comp.onToggleStatus(MOCK_ARTICLES[0]);

    adminApiMock.deleteArticle.mockReturnValueOnce(throwError(() => new Error('500')));
    comp.openDeleteModal(MOCK_ARTICLES[0]);
    comp.deleteConfirmationText.set('EXCLUIR');
    comp.confirmDelete();
    expect(comp.deleting()).toBe(false);

    adminApiMock.getArticle.mockReturnValueOnce(throwError(() => new Error('404')));
    comp.openEditForm('missing');
    expect(comp.mode()).toBe('list');

    adminApiMock.createArticle.mockReturnValueOnce(throwError(() => new Error('500')));
    comp.openCreateForm();
    comp.patchForm('title', 'T');
    comp.patchForm('summary', 'S');
    comp.onSaveArticle();
    expect(comp.saving()).toBe(false);
  });

  describe('lista com lmd-data-table', () => {
    const makeArticle = (i: number, active: boolean): ArticleSummary => ({
      ...MOCK_ARTICLES[0],
      id: `a${i}`,
      title: `Artigo ${String(i).padStart(2, '0')}`,
      slug: `artigo-${i}`,
      is_active: active,
      lesson_key: null,
    });

    it('shows status filters with counts from the loaded list', () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      adminApiMock.listArticles.mockReturnValue(
        of({ items: [makeArticle(1, true), makeArticle(2, true), makeArticle(3, false)], total: 3 }),
      );
      fixture.componentInstance.loadArticles();
      fixture.detectChanges();

      const group = (fixture.nativeElement as HTMLElement).querySelector(
        '[role="group"][aria-label="Filtrar por status"]',
      ) as HTMLElement;
      expect(group.textContent).toContain('Todos 3');
      expect(group.textContent).toContain('Publicados 2');
      expect(group.textContent).toContain('Rascunhos 1');
    });

    it('filters by status on the client without a new request', () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      adminApiMock.listArticles.mockReturnValue(
        of({ items: [makeArticle(1, true), makeArticle(2, true), makeArticle(3, false)], total: 3 }),
      );
      fixture.componentInstance.loadArticles();
      const before = adminApiMock.listArticles.mock.calls.length;

      fixture.componentInstance.setStatusFilter('draft');

      expect(fixture.componentInstance.visibleArticles().map((a) => a.id)).toEqual(['a3']);
      expect(adminApiMock.listArticles.mock.calls.length).toBe(before);
    });

    it('paginates 20 per page over the loaded articles', () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      const items = Array.from({ length: 25 }, (_, i) => makeArticle(i + 1, true));
      adminApiMock.listArticles.mockReturnValue(of({ items, total: 25 }));
      fixture.componentInstance.loadArticles();
      fixture.detectChanges();

      const footer = (fixture.nativeElement as HTMLElement).querySelector('[data-part="footer"]');
      expect(footer?.textContent).toContain('1–20 de 25');
    });

    it('renders an icon edit action per row with an accessible name', () => {
      const { fixture } = setup({ role: 'admin' });

      const edit = (fixture.nativeElement as HTMLElement).querySelector(
        'button[aria-label="Editar artigo Salmos 119 e a Letra Lamed"]',
      );
      expect(edit).not.toBeNull();
    });

    it('bulk publish sets active on every selected article and reports the count', async () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      const toast = TestBed.inject(ToastService);
      const successSpy = vi.spyOn(toast, 'success');
      adminApiMock.listArticles.mockReturnValue(
        of({ items: [makeArticle(1, false), makeArticle(2, false)], total: 2 }),
      );
      fixture.componentInstance.loadArticles();

      await fixture.componentInstance.bulkSetActive(true, ['a1', 'a2']);

      expect(adminApiMock.toggleArticleStatus).toHaveBeenCalledWith('a1', true);
      expect(adminApiMock.toggleArticleStatus).toHaveBeenCalledWith('a2', true);
      expect(successSpy).toHaveBeenCalledWith('2 de 2 concluídos.');
    });

    it('keeps failed ids and retries only them', async () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      adminApiMock.listArticles.mockReturnValue(
        of({ items: [makeArticle(1, false), makeArticle(2, false)], total: 2 }),
      );
      fixture.componentInstance.loadArticles();
      adminApiMock.toggleArticleStatus.mockImplementation((id: string, isActive: boolean) =>
        id === 'a2'
          ? throwError(() => new Error('falhou'))
          : of({ ...makeArticle(1, false), id, is_active: isActive }),
      );

      await fixture.componentInstance.bulkSetActive(true, ['a1', 'a2']);
      expect(fixture.componentInstance.bulkResult()?.failed.map((f) => f.id)).toEqual(['a2']);

      adminApiMock.toggleArticleStatus.mockClear();
      adminApiMock.toggleArticleStatus.mockImplementation((id: string, isActive: boolean) =>
        of({ ...makeArticle(2, false), id, is_active: isActive }),
      );
      await fixture.componentInstance.retryFailedBulk();

      expect(adminApiMock.toggleArticleStatus).toHaveBeenCalledTimes(1);
      expect(adminApiMock.toggleArticleStatus).toHaveBeenCalledWith('a2', true);
    });

    it('ignores a second bulk call while one is running', async () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      adminApiMock.listArticles.mockReturnValue(of({ items: [makeArticle(1, false)], total: 1 }));
      fixture.componentInstance.loadArticles();
      adminApiMock.toggleArticleStatus.mockClear();

      const first = fixture.componentInstance.bulkSetActive(true, ['a1']);
      const second = fixture.componentInstance.bulkSetActive(true, ['a1']);
      await Promise.all([first, second]);

      expect(adminApiMock.toggleArticleStatus).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps error toasts on screen until the user dismisses them', () => {
    const { fixture, adminApiMock } = setup({ role: 'admin' });
    adminApiMock.getArticle.mockReturnValueOnce(throwError(() => new Error('404')));
    fixture.componentInstance.openEditForm('missing');
    fixture.detectChanges();

    const toast = TestBed.inject(ToastService);
    const errorToast = toast.toasts().find((item) => item.tone === 'danger');
    expect(errorToast?.durationMs).toBe(0);
  });

  it('cancels the previous list request when the search changes', () => {
    const { fixture, adminApiMock } = setup({ role: 'admin' });
    let cancelled = false;
    adminApiMock.listArticles.mockReturnValueOnce(
      new Observable(() => () => {
        cancelled = true;
      }),
    );

    fixture.componentInstance.onSearchChange('ex');
    fixture.componentInstance.onSearchChange('exe');

    expect(cancelled).toBe(true);
  });

  describe('formulário com lmd-form-layout', () => {
    it('shows a loading state while an existing article is fetched, without the previous form data', () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      fixture.componentInstance.openCreateForm();
      fixture.componentInstance.form.update((f) => ({ ...f, title: 'Rascunho anterior' }));
      adminApiMock.getArticle.mockReturnValueOnce(NEVER);
      fixture.componentInstance.openEditForm('art-1');
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('h1')?.textContent).toContain('Carregando artigo');
      expect((host.querySelector('#art-title') as HTMLInputElement).value).toBe('');
      expect(host.querySelector('form')?.getAttribute('aria-busy')).toBe('true');
    });

    function clickPillByText(host: HTMLElement, text: string): void {
      const pill = Array.from(host.querySelectorAll('lmd-pill-button')).find((el) =>
        el.textContent?.trim() === text,
      );
      (pill?.querySelector('button') as HTMLButtonElement).click();
    }

    it('asks before discarding unsaved changes when clicking Cancelar', () => {
      const { fixture } = setup({ role: 'admin' });
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      fixture.componentInstance.openCreateForm();
      fixture.componentInstance.form.update((f) => ({ ...f, title: 'Rascunho em andamento' }));
      fixture.detectChanges();

      clickPillByText(fixture.nativeElement as HTMLElement, 'Cancelar');
      fixture.detectChanges();

      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.mode()).toBe('form');
    });

    it('leaves the form without asking when nothing changed', () => {
      const { fixture } = setup({ role: 'admin' });
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      fixture.componentInstance.openCreateForm();
      fixture.detectChanges();

      clickPillByText(fixture.nativeElement as HTMLElement, 'Cancelar');
      fixture.detectChanges();

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(fixture.componentInstance.mode()).toBe('list');
    });

    it('does not submit the form when pressing Enter in single-line fields', () => {
      const { fixture } = setup({ role: 'admin' });
      fixture.componentInstance.openCreateForm();
      fixture.detectChanges();

      const books = (fixture.nativeElement as HTMLElement).querySelector('#art-books') as HTMLInputElement;
      const notPrevented = books.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );

      expect(notPrevented).toBe(false);
    });

    it('adds a highlight with Enter in the highlight field without submitting', () => {
      const { fixture } = setup({ role: 'admin' });
      fixture.componentInstance.openCreateForm();
      fixture.detectChanges();

      const input = (fixture.nativeElement as HTMLElement).querySelector('#art-highlight-input') as HTMLInputElement;
      input.value = 'Esperança viva';
      input.dispatchEvent(new Event('input'));
      const notPrevented = input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
      fixture.detectChanges();

      expect(notPrevented).toBe(false);
      expect(fixture.componentInstance.form().highlights).toContain('Esperança viva');
    });

    it('renders the form inside lmd-form-layout with a section nav', () => {
      const { fixture } = setup({ role: 'admin' });
      fixture.componentInstance.openCreateForm();
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('lmd-form-layout')).not.toBeNull();
      const nav = host.querySelector('nav[aria-label="Seções do formulário"]');
      expect(nav?.querySelector('a[href="#dados"]')).not.toBeNull();
      expect(nav?.querySelector('a[href="#perigo"]')).not.toBeNull();
    });

    it('keeps save in the sticky actions bar', () => {
      const { fixture } = setup({ role: 'admin' });
      fixture.componentInstance.openCreateForm();
      fixture.detectChanges();

      const region = (fixture.nativeElement as HTMLElement).querySelector(
        '[role="region"][aria-label="Ações do formulário"]',
      );
      expect(region?.textContent).toContain('Salvar Artigo');
    });

    it('requires typing the confirmation before deleting from the danger zone', () => {
      const { fixture, adminApiMock } = setup({ role: 'admin' });
      fixture.componentInstance.openEditForm('art-1');
      fixture.detectChanges();

      fixture.componentInstance.openDeleteFromForm();
      fixture.componentInstance.confirmDelete();
      expect(adminApiMock.deleteArticle).not.toHaveBeenCalled();

      fixture.componentInstance.deleteConfirmationText.set('EXCLUIR');
      fixture.componentInstance.confirmDelete();
      expect(adminApiMock.deleteArticle).toHaveBeenCalledWith('art-1');
    });
  });

  it('switches between visual, html and preview modes in the rich text editor and preserves visual content on return', () => {
    const { fixture } = setup({ queryParams: { action: 'new' } });
    const comp = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(comp.editorView()).toBe('visual');
    expect(host.querySelector('#art-content-visual')).not.toBeNull();
    expect(host.querySelector('#art-content')).toBeNull();
    expect(host.querySelector('lmd-article-rich-text')).toBeNull();

    comp.patchForm('content', '<p>Salmos 119:105</p>');
    comp.setEditorView('preview');
    fixture.detectChanges();
    expect(host.querySelector('#art-content-visual')).toBeNull();
    expect(host.querySelector('lmd-article-rich-text')).not.toBeNull();

    comp.setEditorView('html');
    fixture.detectChanges();
    expect(host.querySelector('#art-content')).not.toBeNull();
    expect(host.querySelector('lmd-article-rich-text')).toBeNull();

    comp.setEditorView('visual');
    fixture.detectChanges();
    const visualEl = host.querySelector('#art-content-visual') as HTMLElement | null;
    expect(visualEl).not.toBeNull();
    expect(visualEl?.innerHTML).toContain('Salmos 119:105');

    comp.patchForm('content', '<p>Texto seguro</p><script>alert(1)</script><img src=x onerror=alert(1)>');
    comp.setEditorView('html');
    fixture.detectChanges();
    comp.setEditorView('visual');
    fixture.detectChanges();
    const sanitizedVisual = host.querySelector('#art-content-visual') as HTMLElement;
    expect(sanitizedVisual.innerHTML).toContain('Texto seguro');
    expect(sanitizedVisual.innerHTML).not.toContain('<script');
    expect(sanitizedVisual.innerHTML).not.toContain('onerror');
  });

  it('renders the page title through the shared lmd-page-header', () => {
    const { fixture } = setup({ role: 'admin' });
    fixture.detectChanges();

    const heading = (fixture.nativeElement as HTMLElement).querySelector('lmd-page-header h1');
    expect(heading?.textContent?.trim()).toBe('Artigos & Estudos');
  });

  it('supports vertical filter (Todas | Adolescentes | Exploradores), discrete badge, and form selector', () => {
    const { fixture, adminApiMock } = setup({ role: 'admin' });
    adminApiMock.listArticles.mockReturnValue(
      of({
        items: [
          { ...MOCK_ARTICLES[0], vertical: 'adolescentes' },
          { ...MOCK_ARTICLES[0], id: 'art-exp', title: 'Aventura no Deserto', vertical: 'exploradores' },
        ],
        total: 2,
      }),
    );
    fixture.componentInstance.loadArticles();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const verticalGroup = host.querySelector(
      '[role="group"][aria-label="Filtrar por vertical"]',
    ) as HTMLElement;
    expect(verticalGroup).not.toBeNull();
    expect(verticalGroup.textContent).toContain('Todas');
    expect(verticalGroup.textContent).toContain('Adolescentes');
    expect(verticalGroup.textContent).toContain('Exploradores');

    // Discrete badges on list rows
    expect(host.textContent).toContain('Adolescentes');
    expect(host.textContent).toContain('Exploradores');

    const expFilterBtn = Array.from(verticalGroup.querySelectorAll('button')).find((b) =>
      b.textContent?.trim().includes('Exploradores'),
    ) as HTMLButtonElement;
    expFilterBtn.click();
    expect(adminApiMock.listArticles).toHaveBeenCalledWith(
      expect.objectContaining({ vertical: 'exploradores' }),
    );

    const allFilterBtn = Array.from(verticalGroup.querySelectorAll('button')).find((b) =>
      b.textContent?.trim().includes('Todas'),
    ) as HTMLButtonElement;
    allFilterBtn.click();
    const lastCallArg = adminApiMock.listArticles.mock.calls.at(-1)?.[0];
    expect(lastCallArg?.vertical).toBeUndefined();

    // Form selector defaults to 'adolescentes' and sends chosen vertical on save
    fixture.componentInstance.openCreateForm();
    fixture.detectChanges();
    expect(fixture.componentInstance.form().vertical).toBe('adolescentes');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Público / Vertical');

    fixture.componentInstance.patchForm('title', 'Artigo Exploradores');
    fixture.componentInstance.patchForm('summary', 'Resumo para pré-adolescentes');
    fixture.componentInstance.patchForm('vertical', 'exploradores');
    fixture.componentInstance.onSaveArticle();

    expect(adminApiMock.createArticle).toHaveBeenCalledWith(
      expect.objectContaining({ vertical: 'exploradores' }),
    );
  });
});
