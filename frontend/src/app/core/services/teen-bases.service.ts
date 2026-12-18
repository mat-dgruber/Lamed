import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { buildHttpParams, getApiBaseUrl } from './api.utils';

export interface TeenBasesKpis {
  readonly total_hugs: number;
  readonly total_bases: number;
  readonly ufs_reached: number;
  readonly countries_reached: number;
  readonly uf_counts: Readonly<Record<string, number>>;
  readonly uf_base_counts?: Readonly<Record<string, number>>;
  readonly international_counts: Readonly<Record<string, number>>;
  readonly updated_at?: string;
}

export interface TeenBaseItem {
  readonly id: string;
  readonly name: string;
  readonly church_or_district?: string | null;
  readonly city: string;
  readonly state_code?: string | null;
  readonly country_code: string;
  readonly hugs_count: number;
  readonly first_hug_at?: string | null;
  readonly last_hug_at?: string | null;
}

export interface TeenBaseRankingParams {
  readonly uf?: string;
  readonly q?: string;
  readonly limit?: number;
  readonly offset?: number;
  readonly country_code?: string;
}

export interface TeenBaseRankingResponse {
  readonly items: readonly TeenBaseItem[];
  readonly total?: number;
}

export interface CreateHugRequestPayload {
  readonly base_name: string;
  readonly church_or_district?: string;
  readonly city: string;
  readonly state_code?: string;
  readonly country_code: string;
  readonly message: string;
  readonly website?: string;
}

export interface CreateHugRequestResponse {
  readonly id: string;
  readonly status: 'pending' | 'used' | 'archived';
  readonly created_at?: string;
}

@Injectable({ providedIn: 'root' })
export class TeenBasesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = getApiBaseUrl();

  getKpis(): Observable<TeenBasesKpis> {
    return this.http.get<TeenBasesKpis>(`${this.baseUrl}/teen-bases/kpis`);
  }

  getRanking(params?: TeenBaseRankingParams): Observable<TeenBaseRankingResponse> {
    return this.http.get<TeenBaseRankingResponse>(`${this.baseUrl}/teen-bases/ranking`, {
      params: buildHttpParams(params),
    });
  }

  createHugRequest(payload: CreateHugRequestPayload): Observable<CreateHugRequestResponse> {
    return this.http.post<CreateHugRequestResponse>(
      `${this.baseUrl}/teen-bases/requests`,
      payload,
    );
  }
}
