import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface TeenBase {
  normalized_key: string;
  name: string;
  city: string;
  uf: string;
  hugs_count: number;
  church?: string;
  active: boolean;
  first_request_at?: string;
  last_hug_at?: string;
}

export interface HugRequestPayload {
  base_name: string;
  city: string;
  uf: string;
  church?: string;
  message?: string;
  author_name?: string;
  honeypot?: string;
}

export interface TeenBaseSummary {
  uf_counts: Record<string, number>;
  total_bases: number;
  total_hugs: number;
  top_bases: TeenBase[];
  bases?: TeenBase[];
}

@Injectable({ providedIn: 'root' })
export class TeenBasesService {
  private readonly http = inject(HttpClient);
  readonly summary = signal<TeenBaseSummary | null>(null);

  getSummary(): Observable<TeenBaseSummary> {
    return this.http
      .get<TeenBaseSummary>(`${environment.apiUrl}/teen-bases/summary`)
      .pipe(tap((summary) => this.summary.set(summary)));
  }

  submitRequest(payload: HugRequestPayload): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/teen-bases/requests`, payload);
  }
}
