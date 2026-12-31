import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { buildHttpParams, getApiBaseUrl } from './api.utils';
import type { Vertical } from '../models/vertical.model';
import type { ArticleSummary } from './article.service';
import type { BundleDetail, BundleSummary } from './bundle.service';
import type { TeenBasesKpis } from './teen-bases.service';
import type { VideoItem } from './video.service';

export interface HomeVideoItem extends VideoItem {
  readonly video_id?: string | null;
  readonly thumbnail_url?: string | null;
}

export interface HomeStats {
  readonly total_articles: number;
  readonly total_bundles: number;
  readonly total_videos: number;
  readonly total_playlists?: number;
}

export interface HomeSummary {
  readonly latest_bundle: BundleSummary | BundleDetail | null;
  readonly latest_articles: readonly ArticleSummary[];
  readonly latest_videos: readonly HomeVideoItem[];
  readonly stats: HomeStats;
  readonly abracos_kpis: TeenBasesKpis;
}

@Injectable({ providedIn: 'root' })
export class HomeService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = getApiBaseUrl();

  getSummary(vertical?: Vertical): Observable<HomeSummary> {
    return this.http.get<HomeSummary>(`${this.baseUrl}/home/summary`, {
      params: buildHttpParams({ vertical }),
    });
  }
}
