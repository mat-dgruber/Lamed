import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { buildHttpParams, getApiBaseUrl } from './api.utils';
import type { Vertical } from '../models/vertical.model';

export type BundleResourceType =
  | 'pdf'
  | 'slides'
  | 'infografico'
  | 'audio'
  | 'video'
  | 'mapa_mental'
  | 'guia';

export interface BundleResource {
  readonly title: string;
  readonly type: BundleResourceType | string;
  readonly url: string;
  readonly preview_url?: string | null;
  readonly file_name?: string | null;
}

export interface BundleSummary {
  readonly resources_count?: number;
  readonly id: string;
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
  readonly is_active: boolean;
  readonly published_at: string;
  readonly created_at?: string;
  readonly updated_at?: string;
  readonly vertical?: Vertical;
}

export interface BundleDetail extends BundleSummary {
  readonly article_content?: string | null;
  readonly article_url?: string | null;
  readonly resources: readonly BundleResource[];
  readonly related_video_urls?: readonly string[];
}

export interface BundleListParams {
  readonly limit?: number;
  readonly start_after_id?: string;
  readonly q?: string;
  readonly year?: number;
  readonly quarter?: number;
  readonly resource_type?: string;
  readonly lesson_key?: string;
  readonly vertical?: Vertical;
}

export interface BundleListResponse {
  readonly items: readonly BundleSummary[];
  readonly next_cursor?: string | null;
  readonly total?: number;
}

@Injectable({ providedIn: 'root' })
export class BundleService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = getApiBaseUrl();

  list(params?: BundleListParams): Observable<BundleListResponse> {
    return this.http.get<BundleListResponse>(`${this.baseUrl}/bundles/`, {
      params: buildHttpParams(params),
    });
  }

  getLatest(vertical?: Vertical): Observable<BundleDetail> {
    return this.http.get<BundleDetail>(`${this.baseUrl}/bundles/latest`, {
      params: buildHttpParams({ vertical }),
    });
  }

  getById(id: string): Observable<BundleDetail> {
    return this.http.get<BundleDetail>(`${this.baseUrl}/bundles/${encodeURIComponent(id)}`);
  }
}
