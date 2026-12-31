import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdminApiService, AdminSessionUser } from './admin-api.service';

describe('AdminApiService', () => {
  let service: AdminApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('exchanges Firebase ID token via POST /api/admin/session and updates session signals', () => {
    const user: AdminSessionUser = {
      uid: 'uid-1',
      email: 'admin@lamed148.com.br',
      display_name: 'Admin Lamed',
      role: 'admin',
      authenticated: true,
    };

    let received: AdminSessionUser | undefined;
    service.createSession('firebase-id-token-123').subscribe((res) => {
      received = res;
    });

    const req = httpMock.expectOne('/api/admin/session');
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({ id_token: 'firebase-id-token-123' });
    req.flush(user);

    expect(received).toEqual(user);
    expect(service.sessionUser()).toEqual(user);
    expect(service.isAuthenticated()).toBe(true);
    expect(service.isAdmin()).toBe(true);
  });

  it('checks session via GET /api/admin/session and returns null on 401 without throwing', () => {
    let result: AdminSessionUser | null | undefined;
    service.checkSession().subscribe((res) => {
      result = res;
    });

    const req = httpMock.expectOne('/api/admin/session');
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    req.flush({ detail: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(result).toBeNull();
    expect(service.sessionUser()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
    expect(service.sessionLoaded()).toBe(true);
  });

  it('logs out via DELETE /api/admin/session and clears session state', () => {
    service.setSessionUser({
      uid: 'u-editor',
      role: 'editor',
      authenticated: true,
    });
    expect(service.isAuthenticated()).toBe(true);
    expect(service.isAdmin()).toBe(false);

    let done = false;
    service.logout().subscribe(() => {
      done = true;
    });

    const req = httpMock.expectOne('/api/admin/session');
    expect(req.request.method).toBe('DELETE');
    expect(req.request.withCredentials).toBe(true);
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(done).toBe(true);
    expect(service.sessionUser()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });

  it('fetches analytics overview and readiness health', () => {
    service.getAnalyticsOverview().subscribe((data) => {
      expect(data.total_articles).toBe(18);
      expect(data.ga4_available).toBe(true);
    });

    const analyticsReq = httpMock.expectOne('/api/admin/analytics/overview');
    expect(analyticsReq.request.method).toBe('GET');
    expect(analyticsReq.request.withCredentials).toBe(true);
    analyticsReq.flush({
      visitors_30d: 1200,
      realtime_users: 14,
      total_bundles: 44,
      total_articles: 18,
      bases_reached: 32,
      top_contents: [],
      traffic_sources: [],
      ga4_available: true,
    });

    service.getSystemHealth().subscribe((health) => {
      expect(health.firestore_ok).toBe(true);
    });

    const healthReq = httpMock.expectOne('/api/admin/health');
    expect(healthReq.request.method).toBe('GET');
    healthReq.flush({
      firestore_ok: true,
      drive_ok: true,
      last_youtube_sync_at: '2026-12-08T10:00:00Z',
      last_cache_rebuild_at: '2026-12-08T11:00:00Z',
    });
  });

  it('supports bundles CRUD, importDriveFolder and regenerateZip', () => {
    service
      .importDriveFolder({
        folder_id_or_url: 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQr',
        lesson_key: '2026-Q4-L10',
      })
      .subscribe((res) => {
        expect(res.draft.lesson_key).toBe('2026-Q4-L10');
        expect(res.draft.zip_url).toContain('bundles-zips/2026-Q4-L10.zip');
      });

    const importReq = httpMock.expectOne('/api/admin/bundles/import-drive-folder');
    expect(importReq.request.method).toBe('POST');
    expect(importReq.request.withCredentials).toBe(true);
    importReq.flush({
      draft: {
        title: 'Lição 10',
        description: 'Kit semanal',
        lesson_key: '2026-Q4-L10',
        zip_url: 'https://storage.googleapis.com/lamed/bundles-zips/2026-Q4-L10.zip',
        zip_status: 'ready',
        zip_size_bytes: 2048000,
        resource_types: ['pdf', 'slides'],
        resources: [],
      },
      warnings: [],
    });

    service.regenerateBundleZip('bundle-1').subscribe();
    const regenReq = httpMock.expectOne('/api/admin/bundles/bundle-1/regenerate-zip');
    expect(regenReq.request.method).toBe('POST');
    regenReq.flush({ id: 'bundle-1' });

    service.toggleBundleStatus('bundle-1', false).subscribe();
    const toggleReq = httpMock.expectOne('/api/admin/bundles/bundle-1');
    expect(toggleReq.request.method).toBe('PATCH');
    expect(toggleReq.request.body).toEqual({ is_active: false });
    toggleReq.flush({ id: 'bundle-1', is_active: false });

    service.deleteBundle('bundle-1').subscribe();
    const delReq = httpMock.expectOne('/api/admin/bundles/bundle-1');
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null);
  });

  it('supports articles CRUD and WebP cover upload via FormData', () => {
    const blob = new Blob(['webp-bytes'], { type: 'image/webp' });
    service.uploadCoverImage(blob, 'capa.webp', 'covers').subscribe((res) => {
      expect(res.url).toContain('.webp');
    });

    const uploadReq = httpMock.expectOne('/api/admin/storage/upload');
    expect(uploadReq.request.method).toBe('POST');
    expect(uploadReq.request.body instanceof FormData).toBe(true);
    expect((uploadReq.request.body as FormData).get('folder')).toBe('covers');
    uploadReq.flush({
      url: 'https://storage.googleapis.com/lamed/covers/capa.webp',
      path: 'covers/capa.webp',
      content_type: 'image/webp',
      size_bytes: 10,
    });

    service
      .listArticles({ status: 'draft', pillar: 'exegese', q: 'salmos' })
      .subscribe((res) => {
        expect(res.items.length).toBe(0);
      });

    const listReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/admin/articles' &&
        r.params.get('status') === 'draft' &&
        r.params.get('pillar') === 'exegese' &&
        r.params.get('q') === 'salmos',
    );
    expect(listReq.request.method).toBe('GET');
    listReq.flush({ items: [], total: 0 });
  });

  it('supports videos, abracos, storage/cache and settings/roles/audit endpoints', () => {
    service.syncYoutubeIncremental().subscribe();
    expect(httpMock.expectOne('/api/admin/sync-youtube').request.method).toBe('POST');
    httpMock.match('/api/admin/sync-youtube').forEach((r) => r.flush({ synced: 2 }));

    service.importYoutubeHistory().subscribe();
    const histReq = httpMock.expectOne('/api/admin/videos/import-history');
    expect(histReq.request.method).toBe('POST');
    histReq.flush({ synced: 386 });

    service.incrementBaseHug('base-1', 1).subscribe();
    const incReq = httpMock.expectOne('/api/admin/teen-bases/base-1/increment');
    expect(incReq.request.method).toBe('POST');
    incReq.flush({ id: 'base-1', hugs_count: 5 });

    service.getStorageInventory().subscribe();
    const invReq = httpMock.expectOne('/api/admin/storage/inventory');
    expect(invReq.request.method).toBe('GET');
    invReq.flush({ total_bytes: 100, files: [], orphans: [] });

    service.rebuildSummaries().subscribe();
    const rebuildReq = httpMock.expectOne('/api/admin/cache/rebuild-summaries');
    expect(rebuildReq.request.method).toBe('POST');
    rebuildReq.flush({ rebuilt: true, summaries: ['meta/home_summary'] });

    service.listAuditLogs({ action: 'create', limit: 20 }).subscribe();
    const auditReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/admin/audit-logs' &&
        r.params.get('action') === 'create' &&
        r.params.get('limit') === '20',
    );
    expect(auditReq.request.method).toBe('GET');
    auditReq.flush({ items: [] });

    service.getReadiness().subscribe();
    httpMock.expectOne('/api/readyz').flush({ status: 'ok' });

    service.getBundle('b1').subscribe();
    httpMock.expectOne('/api/admin/bundles/b1').flush({ id: 'b1' });

    service
      .createBundle({
        title: 'B1',
        description: 'Desc',
        resource_types: [],
        resources: [],
        is_active: false,
      })
      .subscribe();
    httpMock.expectOne('/api/admin/bundles').flush({ id: 'b1' });

    service
      .updateBundle('b1', {
        title: 'B1',
        description: 'Desc',
        resource_types: [],
        resources: [],
        is_active: true,
      })
      .subscribe();
    httpMock.expectOne('/api/admin/bundles/b1').flush({ id: 'b1' });

    service.listBundles({ status: 'active', q: 'licao' }).subscribe();
    httpMock
      .expectOne(
        (r) =>
          r.url === '/api/admin/bundles' &&
          r.params.get('status') === 'active' &&
          r.params.get('q') === 'licao',
      )
      .flush({ items: [] });

    service.getArticle('a1').subscribe();
    httpMock.expectOne('/api/admin/articles/a1').flush({ id: 'a1' });

    service
      .createArticle({
        title: 'A1',
        summary: 'Sum',
        content: '<p>Hi</p>',
        author: 'Lamed',
        tags: [],
        is_active: false,
      })
      .subscribe();
    httpMock.expectOne('/api/admin/articles').flush({ id: 'a1' });

    service
      .updateArticle('a1', {
        title: 'A1',
        summary: 'Sum',
        content: '<p>Hi</p>',
        author: 'Lamed',
        tags: [],
        is_active: true,
      })
      .subscribe();
    httpMock.expectOne('/api/admin/articles/a1').flush({ id: 'a1' });

    service.toggleArticleStatus('a1', true).subscribe();
    httpMock.expectOne('/api/admin/articles/a1').flush({ id: 'a1', is_active: true });

    service.deleteArticle('a1').subscribe();
    httpMock.expectOne('/api/admin/articles/a1').flush(null);

    service.listVideos({ status: 'all' }).subscribe();
    httpMock.expectOne((r) => r.url === '/api/admin/videos').flush({ items: [] });

    service.updateVideo('v1', { lesson_key: '2026-Q4-L10' }).subscribe();
    httpMock.expectOne('/api/admin/videos/v1').flush({ id: 'v1' });

    service.listTeenBases({ q: 'central' }).subscribe();
    httpMock.expectOne((r) => r.url === '/api/admin/teen-bases').flush({ items: [] });

    service.listHugRequests('pending').subscribe();
    httpMock.expectOne((r) => r.url === '/api/admin/hug-requests').flush({ items: [] });

    service.updateHugRequestStatus('hr1', 'used').subscribe();
    httpMock.expectOne('/api/admin/hug-requests/hr1').flush({ id: 'hr1', status: 'used' });

    service.importTeenBasesBatch({ format: 'csv', content: 'name,city\nA,SP' }).subscribe((res) => {
      expect(res.created).toBe(1);
      expect(res.updated).toBe(0);
    });
    const csvImportReq = httpMock.expectOne('/api/admin/teen-bases/import');
    expect(csvImportReq.request.body).toEqual({
      csv_content: 'name,city\nA,SP',
      dry_run: false,
    });
    csvImportReq.flush({ imported_count: 1, created_count: 1, updated_count: 0, batches: 1 });

    service.mergeTeenBases('src', 'dst').subscribe();
    httpMock.expectOne('/api/admin/teen-bases/merge').flush({ id: 'dst' });

    service.deleteOrphanFiles(['covers/old.webp']).subscribe();
    httpMock
      .expectOne('/api/admin/storage/delete-orphans')
      .flush({ deleted_count: 1, freed_bytes: 100 });

    service.invalidateCache().subscribe();
    httpMock.expectOne('/api/admin/cache/invalidate').flush({ invalidated: true });

    service.listAdminUsers().subscribe();
    httpMock.expectOne('/api/admin/users').flush({ items: [] });

    service.assignUserRole('u2', 'editor').subscribe();
    httpMock.expectOne('/api/admin/users/role').flush({ uid: 'u2', role: 'editor' });

    service.setSessionUser({ uid: 'u2', role: 'editor', authenticated: true });
    expect(service.isEditorOrAdmin()).toBe(true);
  });

  it('sends vertical query param on list endpoints and vertical field on create/update/patch/drive-import payloads', () => {
    service.listArticles({ vertical: 'exploradores' }).subscribe();
    const artListReq = httpMock.expectOne(
      (r) => r.url === '/api/admin/articles' && r.params.get('vertical') === 'exploradores',
    );
    expect(artListReq.request.method).toBe('GET');
    artListReq.flush({ items: [] });

    service.listBundles({ vertical: 'adolescentes' }).subscribe();
    const bndListReq = httpMock.expectOne(
      (r) => r.url === '/api/admin/bundles' && r.params.get('vertical') === 'adolescentes',
    );
    expect(bndListReq.request.method).toBe('GET');
    bndListReq.flush({ items: [] });

    service.listVideos({ vertical: 'exploradores' }).subscribe();
    const vidListReq = httpMock.expectOne(
      (r) => r.url === '/api/admin/videos' && r.params.get('vertical') === 'exploradores',
    );
    expect(vidListReq.request.method).toBe('GET');
    vidListReq.flush({ items: [] });

    service
      .importDriveFolder({
        folder_id_or_url: 'folder-exp-1',
        lesson_key: '2026-Q4-L01',
        vertical: 'exploradores',
      })
      .subscribe((res) => {
        expect(res.draft.vertical).toBe('exploradores');
      });
    const driveReq = httpMock.expectOne('/api/admin/bundles/import-drive-folder');
    expect(driveReq.request.body).toEqual({
      folder_id_or_url: 'folder-exp-1',
      lesson_key: '2026-Q4-L01',
      vertical: 'exploradores',
    });
    driveReq.flush({
      lesson_key: '2026-Q4-L01',
      vertical: 'exploradores',
      resource_types: [],
      resources: [],
    });

    service
      .createBundle({
        title: 'B-exp',
        description: 'Desc',
        resource_types: [],
        resources: [],
        is_active: false,
        vertical: 'exploradores',
      })
      .subscribe();
    const createBundleReq = httpMock.expectOne('/api/admin/bundles');
    expect(createBundleReq.request.body).toEqual(
      expect.objectContaining({ vertical: 'exploradores' }),
    );
    createBundleReq.flush({ id: 'b-exp', vertical: 'exploradores' });

    service
      .createArticle({
        title: 'A-exp',
        summary: 'Sum',
        content: '<p>Oi</p>',
        author: 'Lamed',
        tags: [],
        is_active: false,
        vertical: 'exploradores',
      })
      .subscribe();
    const createArticleReq = httpMock.expectOne('/api/admin/articles');
    expect(createArticleReq.request.body).toEqual(
      expect.objectContaining({ vertical: 'exploradores' }),
    );
    createArticleReq.flush({ id: 'a-exp', vertical: 'exploradores' });

    service.updateVideo('v-exp', { vertical: 'exploradores' }).subscribe();
    const patchVideoReq = httpMock.expectOne('/api/admin/videos/v-exp');
    expect(patchVideoReq.request.method).toBe('PATCH');
    expect(patchVideoReq.request.body).toEqual({ vertical: 'exploradores' });
    patchVideoReq.flush({ id: 'v-exp', vertical: 'exploradores' });
  });
});
