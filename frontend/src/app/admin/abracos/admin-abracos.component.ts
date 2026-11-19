import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export interface HugRequest {
  id: string;
  base_name: string;
  city: string;
  uf: string;
  church: string;
  message: string;
  author_name: string;
  status: string;
  origin: string;
  youtube_comment_id: string | null;
  youtube_video_id: string | null;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

@Component({
  selector: 'app-admin-abracos',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './admin-abracos.component.html',
  styles: [],
})
export class AdminAbracosComponent implements OnInit {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  requests = signal<HugRequest[]>([]);
  loading = signal<boolean>(false);
  error = signal<boolean>(false);
  feedback = signal<string>('');
  importing = signal<boolean>(false);
  importedCount = signal<number | null>(null);
  actingId = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.feedback.set('');
    this.http.get<HugRequest[]>(`${this.apiUrl}/admin/teen-bases/requests?status_filter=pending`).subscribe({
      next: (data) => {
        this.requests.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  approve(request: HugRequest): void {
    if (this.actingId()) return;
    this.actingId.set(request.id);
    this.http.post(`${this.apiUrl}/admin/teen-bases/requests/${request.id}/approve`, {}).subscribe({
      next: () => {
        this.removeFromList(request);
        this.actingId.set(null);
        this.feedback.set('Pedido aprovado.');
      },
      error: () => {
        this.actingId.set(null);
        this.feedback.set('Erro ao aprovar pedido.');
      },
    });
  }

  reject(request: HugRequest): void {
    if (this.actingId()) return;
    this.actingId.set(request.id);
    this.http.post(`${this.apiUrl}/admin/teen-bases/requests/${request.id}/reject`, {}).subscribe({
      next: () => {
        this.removeFromList(request);
        this.actingId.set(null);
        this.feedback.set('Pedido rejeitado.');
      },
      error: () => {
        this.actingId.set(null);
        this.feedback.set('Erro ao rejeitar pedido.');
      },
    });
  }

  importYoutube(): void {
    this.importing.set(true);
    this.http.post<{ imported: number }>(`${this.apiUrl}/admin/teen-bases/import-youtube`, {}).subscribe({
      next: (res) => {
        this.importedCount.set(res.imported);
        this.importing.set(false);
        this.feedback.set('Importação concluída.');
      },
      error: () => {
        this.importing.set(false);
        this.feedback.set('Erro ao importar comentários.');
      },
    });
  }

  private removeFromList(request: HugRequest): void {
    this.requests.update((list) => list.filter((r) => r.id !== request.id));
  }
}
