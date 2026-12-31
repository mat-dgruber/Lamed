import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { buildHttpParams, getApiBaseUrl } from './api.utils';
import type { Vertical } from '../models/vertical.model';

export interface VideoItem {
  readonly id: string;
  readonly title: string;
  readonly is_short: boolean;
  readonly is_active: boolean;
  readonly published_at: string;
  readonly created_at?: string;
  readonly quarter_key?: string | null;
  readonly playlist_title?: string | null;
  readonly lesson_key?: string | null;
  readonly description?: string;
  readonly vertical?: Vertical;
}

export interface VideoListParams {
  readonly limit?: number;
  readonly start_after_id?: string;
  readonly only_active?: boolean;
  readonly is_short?: boolean;
  readonly quarter_key?: string;
  readonly lesson_key?: string;
  readonly q?: string;
  readonly vertical?: Vertical;
}

export interface VideoListResponse {
  readonly items: readonly VideoItem[];
  readonly next_cursor?: string | null;
  readonly total?: number;
}

@Injectable({ providedIn: 'root' })
export class VideoService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = getApiBaseUrl();

  list(params?: VideoListParams): Observable<VideoListResponse> {
    return this.http.get<VideoListResponse>(`${this.baseUrl}/videos/`, {
      params: buildHttpParams(params),
    });
  }

  getById(id: string): Observable<VideoItem> {
    return this.http.get<VideoItem>(`${this.baseUrl}/videos/${encodeURIComponent(id)}`);
  }
}
