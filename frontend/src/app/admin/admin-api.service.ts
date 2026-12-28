import { HttpClient } from '@angular/common/http';
import { computed, Injectable, inject, signal } from '@angular/core';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { buildHttpParams, getApiBaseUrl } from '../core/services/api.utils';
import { DEFAULT_VERTICAL, type Vertical } from '../core/models/vertical.model';
import {
  ArticleDetail,
  ArticleListParams,
  ArticleListResponse,
  ArticlePillar,
} from '../core/services/article.service';
import {
  BundleDetail,
  BundleListParams,
  BundleListResponse,
  BundleResource,
} from '../core/services/bundle.service';
import {
  TeenBaseItem,
  TeenBaseRankingParams,
  TeenBaseRankingResponse,
} from '../core/services/teen-bases.service';
import { VideoItem, VideoListParams, VideoListResponse } from '../core/services/video.service';

export type AdminRole = 'admin' | 'editor';
export type AdminPublishFilter = 'all' | 'active' | 'draft';

export interface AdminSessionUser {
  readonly uid: string;
  readonly uid_hash?: string;
  readonly email?: string | null;
  readonly display_name?: string | null;
  readonly role: AdminRole;
  readonly authenticated: boolean;
}

export interface AdminTopContentItem {
  readonly title: string;
  readonly path: string;
  readonly views: number;
  readonly type?: string | null;
}

export interface AdminTrafficSource {
  readonly source: string;
  readonly sessions: number;
  readonly percentage?: number | null;
}

export interface AdminAnalyticsOverview {
  readonly visitors_30d: number | null;
  readonly realtime_users: number | null;
  readonly total_bundles: number;
  readonly total_articles: number;
  readonly bases_reached: number;
  readonly top_contents: readonly AdminTopContentItem[];
  readonly traffic_sources: readonly AdminTrafficSource[];
  readonly ga4_available: boolean;
  readonly ga4_status_message?: string | null;
  readonly updated_at?: string | null;
}

export interface AdminSystemHealth {
  readonly firestore_ok: boolean;
  readonly drive_ok: boolean;
  readonly last_youtube_sync_at?: string | null;
  readonly last_cache_rebuild_at?: string | null;
}

export interface AdminBundleListParams extends BundleListParams {
  readonly status?: AdminPublishFilter;
}

export interface AdminBundleUpsertPayload {
  readonly title: string;
  readonly description: string;
  readonly week_number?: number | null;
  readonly year?: number | null;
  readonly quarter?: number | null;
  readonly lesson_key?: string | null;
  readonly author?: string | null;
  readonly video_id?: string | null;
  readonly thumbnail_url?: string | null;
  readonly zip_url?: string | null;
  readonly resource_types: readonly string[];
  readonly resources: readonly BundleResource[];
  readonly article_content?: string | null;
  readonly article_url?: string | null;
  readonly related_video_urls?: readonly string[];
  readonly is_active: boolean;
  readonly vertical?: Vertical;
}

export interface ImportDriveFolderPayload {
  readonly folder_id_or_url: string;
  readonly lesson_key?: string;
  readonly vertical?: Vertical;
}

export interface ImportDriveFolderDraft {
  readonly title: string;
  readonly description: string;
  readonly lesson_key: string;
  readonly year?: number | null;
  readonly quarter?: number | null;
  readonly week_number?: number | null;
  readonly author?: string | null;
  readonly video_id?: string | null;
  readonly thumbnail_url?: string | null;
  readonly zip_url?: string | null;
  readonly zip_status?: 'ready' | 'pending' | 'error';
  readonly zip_size_bytes?: number | null;
  readonly resource_types: readonly string[];
  readonly resources: readonly BundleResource[];
  readonly vertical?: Vertical;
}

export interface ImportDriveFolderResponse {
  readonly draft: ImportDriveFolderDraft;
  readonly warnings?: readonly string[];
}

export interface AdminArticleListParams extends ArticleListParams {
  readonly status?: AdminPublishFilter;
}

export interface AdminArticleUpsertPayload {
  readonly title: string;
  readonly subtitle?: string | null;
  readonly slug?: string | null;
  readonly summary: string;
  readonly content: string;
  readonly cover_image?: string | null;
  readonly author: string;
  readonly pillar?: ArticlePillar | string | null;
  readonly books?: readonly string[];
  readonly series_id?: string | null;
  readonly lesson_key?: string | null;
  readonly video_url?: string | null;
  readonly tags: readonly string[];
  readonly highlights?: readonly string[];
  readonly is_active: boolean;
  readonly vertical?: Vertical;
}

export interface UploadImageResponse {
  readonly url: string;
  readonly path: string;
  readonly content_type: string;
  readonly size_bytes: number;
}

export interface AdminVideoListParams extends VideoListParams {
  readonly status?: AdminPublishFilter;
}

export interface AdminSyncResult {
  readonly synced?: number;
  readonly synced_count?: number;
  readonly created?: number;
  readonly updated?: number;
  readonly linked_bundles?: number;
  readonly created_draft_bundles?: number;
  readonly message?: string;
}

export interface AdminHugRequestItem {
  readonly id: string;
  readonly base_name: string;
  readonly church_or_district?: string | null;
  readonly city: string;
  readonly state_code?: string | null;
  readonly country_code: string;
  readonly message: string;
  readonly status: 'pending' | 'used' | 'archived';
  readonly created_at?: string | null;
}

export interface AdminHugRequestListResponse {
  readonly items: readonly AdminHugRequestItem[];
}

export interface AdminImportTeenBasesPayload {
  readonly format: 'csv' | 'json';
  readonly content: string;
  readonly dry_run?: boolean;
}

export interface AdminImportTeenBasesResult {
  readonly created: number;
  readonly updated: number;
  readonly imported_count?: number;
  readonly batches?: number;
  readonly dry_run?: boolean;
  readonly conflicts?: readonly string[];
}

interface BackendImportTeenBasesResponse {
  readonly imported_count?: number;
  readonly created_count?: number;
  readonly updated_count?: number;
  readonly created?: number;
  readonly updated?: number;
  readonly batches?: number;
  readonly dry_run?: boolean;
  readonly conflicts?: readonly string[];
}

export interface AdminStorageFileItem {
  readonly path: string;
  readonly folder: 'covers' | 'bundles-zips' | 'about' | string;
  readonly size_bytes: number;
  readonly updated_at?: string | null;
  readonly url?: string | null;
  readonly is_orphan?: boolean;
}

export interface AdminStorageInventory {
  readonly total_bytes: number;
  readonly files: readonly AdminStorageFileItem[];
  readonly orphans: readonly AdminStorageFileItem[];
}

export interface AdminDeleteOrphansResult {
  readonly deleted_count: number;
  readonly freed_bytes: number;
}

export interface AdminUserRoleItem {
  readonly uid: string;
  readonly email?: string | null;
  readonly display_name?: string | null;
  readonly role: AdminRole | null;
}

export interface AdminUserListResponse {
  readonly items: readonly AdminUserRoleItem[];
}

export interface AdminAuditLogItem {
  readonly id: string;
  readonly actor_uid_hash: string;
  readonly actor_role: AdminRole | string;
  readonly action: string;
  readonly resource_type: string;
  readonly resource_id: string;
  readonly timestamp: string;
}

export interface AdminAuditLogParams {
  readonly action?: string;
  readonly resource_type?: string;
  readonly limit?: number;
  readonly start_after_id?: string;
}

export interface AdminAuditLogResponse {
  readonly items: readonly AdminAuditLogItem[];
  readonly next_cursor?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = getApiBaseUrl();

  private readonly _sessionUser = signal<AdminSessionUser | null>(null);
  private readonly _sessionLoaded = signal<boolean>(false);

  readonly sessionUser = this._sessionUser.asReadonly();
  readonly sessionLoaded = this._sessionLoaded.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this._sessionUser()?.authenticated));
  readonly isAdmin = computed(() => this._sessionUser()?.role === 'admin');
  readonly isEditorOrAdmin = computed(() => {
    const role = this._sessionUser()?.role;
    return role === 'admin' || role === 'editor';
  });

  setSessionUser(user: AdminSessionUser | null): void {
    this._sessionUser.set(user);
    this._sessionLoaded.set(true);
  }

  getSession(): Observable<AdminSessionUser> {
    return this.http
      .get<AdminSessionUser>(`${this.baseUrl}/admin/session`, { withCredentials: true })
      .pipe(
        tap((user) => {
          this.setSessionUser(user);
        }),
      );
  }

  checkSession(): Observable<AdminSessionUser | null> {
    return this.getSession().pipe(
      map((user) => (user?.authenticated ? user : null)),
      catchError(() => {
        this.setSessionUser(null);
        return of(null);
      }),
    );
  }

  createSession(idToken: string): Observable<AdminSessionUser> {
    return this.http
      .post<AdminSessionUser>(
        `${this.baseUrl}/admin/session`,
        { id_token: idToken },
        { withCredentials: true },
      )
      .pipe(
        tap((user) => {
          this.setSessionUser(user);
        }),
      );
  }

  logout(): Observable<void> {
    return this.http
      .delete<void>(`${this.baseUrl}/admin/session`, { withCredentials: true })
      .pipe(
        tap(() => {
          this._sessionUser.set(null);
          this._sessionLoaded.set(false);
        }),
      );
  }

  getAnalyticsOverview(): Observable<AdminAnalyticsOverview> {
    return this.http
      .get<
        AdminAnalyticsOverview & {
          readonly total_bases?: number;
          readonly degraded?: boolean;
        }
      >(`${this.baseUrl}/admin/analytics/overview`, {
        withCredentials: true,
      })
      .pipe(
        map((res) => ({
          ...res,
          bases_reached: res.bases_reached ?? res.total_bases ?? 0,
          ga4_available:
            res.ga4_available ?? (res.degraded !== undefined ? !res.degraded : true),
          top_contents: res.top_contents ?? [],
          traffic_sources: res.traffic_sources ?? [],
        })),
      );
  }

  getAnalyticsRealtime(): Observable<{ readonly active_users: number; readonly degraded: boolean }> {
    return this.http.get<{ readonly active_users: number; readonly degraded: boolean }>(
      `${this.baseUrl}/admin/analytics/realtime`,
      { withCredentials: true },
    );
  }

  getAnalyticsTopContent(): Observable<{
    readonly items: readonly AdminTopContentItem[];
    readonly degraded: boolean;
  }> {
    return this.http.get<{
      readonly items: readonly AdminTopContentItem[];
      readonly degraded: boolean;
    }>(`${this.baseUrl}/admin/analytics/top-content`, { withCredentials: true });
  }

  getAnalyticsTrafficSources(): Observable<{
    readonly items: readonly AdminTrafficSource[];
    readonly degraded: boolean;
  }> {
    return this.http.get<{
      readonly items: readonly AdminTrafficSource[];
      readonly degraded: boolean;
    }>(`${this.baseUrl}/admin/analytics/traffic-sources`, { withCredentials: true });
  }

  getSystemHealth(): Observable<AdminSystemHealth> {
    return this.http.get<AdminSystemHealth>(`${this.baseUrl}/admin/health`, {
      withCredentials: true,
    });
  }

  getReadiness(): Observable<{ status: string }> {
    return this.http.get<{ status: string }>(`${this.baseUrl}/readyz`);
  }

  listBundles(params?: AdminBundleListParams): Observable<BundleListResponse> {
    return this.http.get<BundleListResponse>(`${this.baseUrl}/admin/bundles`, {
      params: buildHttpParams(params),
      withCredentials: true,
    });
  }

  getBundle(id: string): Observable<BundleDetail> {
    return this.http.get<BundleDetail>(`${this.baseUrl}/admin/bundles/${encodeURIComponent(id)}`, {
      withCredentials: true,
    });
  }

  createBundle(payload: AdminBundleUpsertPayload): Observable<BundleDetail> {
    return this.http.post<BundleDetail>(`${this.baseUrl}/admin/bundles`, payload, {
      withCredentials: true,
    });
  }

  updateBundle(id: string, payload: AdminBundleUpsertPayload): Observable<BundleDetail> {
    return this.http.put<BundleDetail>(
      `${this.baseUrl}/admin/bundles/${encodeURIComponent(id)}`,
      payload,
      { withCredentials: true },
    );
  }

  toggleBundleStatus(id: string, isActive: boolean): Observable<BundleDetail> {
    return this.http.patch<BundleDetail>(
      `${this.baseUrl}/admin/bundles/${encodeURIComponent(id)}`,
      { is_active: isActive },
      { withCredentials: true },
    );
  }

  deleteBundle(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/admin/bundles/${encodeURIComponent(id)}`, {
      withCredentials: true,
    });
  }

  importDriveFolder(payload: ImportDriveFolderPayload): Observable<ImportDriveFolderResponse> {
    return this.http
      .post<
        ImportDriveFolderResponse & {
          readonly lesson_key?: string;
          readonly year?: number | null;
          readonly quarter?: number | null;
          readonly week_number?: number | null;
          readonly zip_url?: string | null;
          readonly zip_size_bytes?: number | null;
          readonly resource_types?: readonly string[];
          readonly resources?: readonly BundleResource[];
          readonly thumbnail_url?: string | null;
          readonly vertical?: Vertical;
        }
      >(`${this.baseUrl}/admin/bundles/import-drive-folder`, payload, { withCredentials: true })
      .pipe(
        map((res) => {
          if (res?.draft) {
            return res;
          }
          const lessonKey = res?.lesson_key ?? payload.lesson_key ?? '';
          return {
            draft: {
              title: lessonKey ? `Lição ${lessonKey}` : 'Material importado do Drive',
              description: 'Pacote semanal importado do Google Drive.',
              lesson_key: lessonKey,
              year: res?.year ?? null,
              quarter: res?.quarter ?? null,
              week_number: res?.week_number ?? null,
              zip_url: res?.zip_url ?? null,
              zip_status: res?.zip_url ? 'ready' : 'pending',
              zip_size_bytes: res?.zip_size_bytes ?? null,
              resource_types: res?.resource_types ?? [],
              resources: res?.resources ?? [],
              thumbnail_url: res?.thumbnail_url ?? null,
              vertical: res?.vertical ?? payload.vertical ?? DEFAULT_VERTICAL,
              is_active: false,
            },
            warnings: res?.warnings ?? [],
          };
        }),
      );
  }

  regenerateBundleZip(id: string): Observable<BundleDetail> {
    return this.http.post<BundleDetail>(
      `${this.baseUrl}/admin/bundles/${encodeURIComponent(id)}/regenerate-zip`,
      {},
      { withCredentials: true },
    );
  }

  listArticles(params?: AdminArticleListParams): Observable<ArticleListResponse> {
    return this.http.get<ArticleListResponse>(`${this.baseUrl}/admin/articles`, {
      params: buildHttpParams(params),
      withCredentials: true,
    });
  }

  getArticle(id: string): Observable<ArticleDetail> {
    return this.http.get<ArticleDetail>(
      `${this.baseUrl}/admin/articles/${encodeURIComponent(id)}`,
      { withCredentials: true },
    );
  }

  createArticle(payload: AdminArticleUpsertPayload): Observable<ArticleDetail> {
    return this.http.post<ArticleDetail>(`${this.baseUrl}/admin/articles`, payload, {
      withCredentials: true,
    });
  }

  updateArticle(id: string, payload: AdminArticleUpsertPayload): Observable<ArticleDetail> {
    return this.http.put<ArticleDetail>(
      `${this.baseUrl}/admin/articles/${encodeURIComponent(id)}`,
      payload,
      { withCredentials: true },
    );
  }

  toggleArticleStatus(id: string, isActive: boolean): Observable<ArticleDetail> {
    return this.http.patch<ArticleDetail>(
      `${this.baseUrl}/admin/articles/${encodeURIComponent(id)}`,
      { is_active: isActive },
      { withCredentials: true },
    );
  }

  deleteArticle(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/admin/articles/${encodeURIComponent(id)}`, {
      withCredentials: true,
    });
  }

  uploadCoverImage(
    file: Blob,
    filename: string,
    folder: 'covers' | 'about' = 'covers',
  ): Observable<UploadImageResponse> {
    const formData = new FormData();
    formData.append('file', file, filename);
    formData.append('folder', folder);
    return this.http.post<UploadImageResponse>(`${this.baseUrl}/admin/storage/upload`, formData, {
      withCredentials: true,
    });
  }

  listVideos(params?: AdminVideoListParams): Observable<VideoListResponse> {
    return this.http.get<VideoListResponse>(`${this.baseUrl}/admin/videos`, {
      params: buildHttpParams(params),
      withCredentials: true,
    });
  }

  updateVideo(
    id: string,
    payload: Partial<Pick<VideoItem, 'lesson_key' | 'is_active' | 'quarter_key' | 'vertical'>>,
  ): Observable<VideoItem> {
    return this.http.patch<VideoItem>(
      `${this.baseUrl}/admin/videos/${encodeURIComponent(id)}`,
      payload,
      { withCredentials: true },
    );
  }

  syncYoutubeIncremental(): Observable<AdminSyncResult> {
    return this.http.post<AdminSyncResult>(
      `${this.baseUrl}/admin/sync-youtube`,
      {},
      { withCredentials: true },
    );
  }

  importYoutubeHistory(): Observable<AdminSyncResult> {
    return this.http.post<AdminSyncResult>(
      `${this.baseUrl}/admin/videos/import-history`,
      {},
      { withCredentials: true },
    );
  }

  listTeenBases(params?: TeenBaseRankingParams): Observable<TeenBaseRankingResponse> {
    return this.http.get<TeenBaseRankingResponse>(`${this.baseUrl}/admin/teen-bases`, {
      params: buildHttpParams(params),
      withCredentials: true,
    });
  }

  incrementBaseHug(id: string, delta = 1): Observable<TeenBaseItem> {
    return this.http.post<TeenBaseItem>(
      `${this.baseUrl}/admin/teen-bases/${encodeURIComponent(id)}/increment`,
      { delta },
      { withCredentials: true },
    );
  }

  listHugRequests(status?: 'pending' | 'used' | 'archived'): Observable<AdminHugRequestListResponse> {
    return this.http.get<AdminHugRequestListResponse>(`${this.baseUrl}/admin/hug-requests`, {
      params: buildHttpParams(status ? { status } : undefined),
      withCredentials: true,
    });
  }

  updateHugRequestStatus(
    id: string,
    status: 'pending' | 'used' | 'archived',
  ): Observable<AdminHugRequestItem> {
    return this.http.patch<AdminHugRequestItem>(
      `${this.baseUrl}/admin/hug-requests/${encodeURIComponent(id)}`,
      { status },
      { withCredentials: true },
    );
  }

  importTeenBasesBatch(
    payload: AdminImportTeenBasesPayload,
  ): Observable<AdminImportTeenBasesResult> {
    const dryRun = Boolean(payload.dry_run);
    let body: { csv_content?: string; items?: readonly unknown[]; dry_run: boolean };

    if (payload.format === 'json') {
      const parsed: unknown = JSON.parse(payload.content);
      const items = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' &&
            parsed !== null &&
            Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : null;
      if (!items) {
        throw new Error('JSON inválido: informe uma lista de bases ([...]) ou {"items": [...]}.');
      }
      body = { items, dry_run: dryRun };
    } else {
      body = { csv_content: payload.content, dry_run: dryRun };
    }

    return this.http
      .post<BackendImportTeenBasesResponse>(
        `${this.baseUrl}/admin/teen-bases/import`,
        body,
        { withCredentials: true },
      )
      .pipe(
        map((res) => ({
          created: res.created_count ?? res.created ?? 0,
          updated: res.updated_count ?? res.updated ?? 0,
          imported_count: res.imported_count,
          batches: res.batches,
          dry_run: res.dry_run,
          conflicts: res.conflicts ?? [],
        })),
      );
  }

  mergeTeenBases(sourceId: string, targetId: string): Observable<TeenBaseItem> {
    return this.http.post<TeenBaseItem>(
      `${this.baseUrl}/admin/teen-bases/merge`,
      { source_id: sourceId, target_id: targetId },
      { withCredentials: true },
    );
  }

  getStorageInventory(): Observable<AdminStorageInventory> {
    return this.http.get<AdminStorageInventory>(`${this.baseUrl}/admin/storage/inventory`, {
      withCredentials: true,
    });
  }

  deleteOrphanFiles(paths: readonly string[]): Observable<AdminDeleteOrphansResult> {
    return this.http.post<AdminDeleteOrphansResult>(
      `${this.baseUrl}/admin/storage/delete-orphans`,
      { paths },
      { withCredentials: true },
    );
  }

  invalidateCache(): Observable<{ invalidated: boolean; rebuilt_at?: string }> {
    return this.http.post<{ invalidated: boolean; rebuilt_at?: string }>(
      `${this.baseUrl}/admin/cache/invalidate`,
      {},
      { withCredentials: true },
    );
  }

  rebuildSummaries(): Observable<{
    rebuilt: boolean;
    summaries: readonly string[];
    updated_at?: string;
  }> {
    return this.http.post<{
      rebuilt: boolean;
      summaries: readonly string[];
      updated_at?: string;
    }>(`${this.baseUrl}/admin/cache/rebuild-summaries`, {}, { withCredentials: true });
  }

  listAdminUsers(): Observable<AdminUserListResponse> {
    return this.http.get<AdminUserListResponse>(`${this.baseUrl}/admin/users`, {
      withCredentials: true,
    });
  }

  assignUserRole(uidOrEmail: string, role: AdminRole | null): Observable<AdminUserRoleItem> {
    return this.http.put<AdminUserRoleItem>(
      `${this.baseUrl}/admin/users/role`,
      { target: uidOrEmail, role },
      { withCredentials: true },
    );
  }

  listAuditLogs(params?: AdminAuditLogParams): Observable<AdminAuditLogResponse> {
    return this.http.get<AdminAuditLogResponse>(`${this.baseUrl}/admin/audit-logs`, {
      params: buildHttpParams(params),
      withCredentials: true,
    });
  }
}
