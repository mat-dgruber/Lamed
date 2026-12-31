import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { buildHttpParams, getApiBaseUrl } from './api.utils';
import type { Vertical } from '../models/vertical.model';

export type ArticlePillar =
  | 'exegese'
  | 'escola-sabatina'
  | 'teologia'
  | 'vida-crista'
  | 'profecias'
  | 'historia-biblica'
  | 'devocional'
  | 'apologetica';

export interface ArticleSummary {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string | null;
  readonly summary: string;
  readonly cover_image?: string | null;
  readonly tags: readonly string[];
  readonly author: string;
  readonly is_active: boolean;
  readonly published_at: string;
  readonly created_at?: string;
  readonly updated_at?: string;
  readonly slug?: string | null;
  readonly reading_time_minutes?: number | null;
  readonly pillar?: ArticlePillar | string | null;
  readonly books?: readonly string[];
  readonly series_id?: string | null;
  readonly lesson_key?: string | null;
  readonly video_url?: string | null;
  readonly vertical?: Vertical;
}

export interface ArticleDetail extends ArticleSummary {
  readonly content: string;
  readonly highlights?: readonly string[];
}

export interface ArticleListParams {
  readonly limit?: number;
  readonly start_after_id?: string;
  readonly q?: string;
  readonly pillar?: string;
  readonly author?: string;
  readonly book?: string;
  readonly series_id?: string;
  readonly lesson_key?: string;
  readonly vertical?: Vertical;
}

export interface ArticleListResponse {
  readonly items: readonly ArticleSummary[];
  readonly next_cursor?: string | null;
  readonly total?: number;
}

@Injectable({ providedIn: 'root' })
export class ArticleService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = getApiBaseUrl();

  list(params?: ArticleListParams): Observable<ArticleListResponse> {
    return this.http.get<ArticleListResponse>(`${this.baseUrl}/articles/`, {
      params: buildHttpParams(params),
    });
  }

  getById(idOrSlug: string): Observable<ArticleDetail> {
    return this.http.get<ArticleDetail>(
      `${this.baseUrl}/articles/${encodeURIComponent(idOrSlug)}`,
    );
  }
}
