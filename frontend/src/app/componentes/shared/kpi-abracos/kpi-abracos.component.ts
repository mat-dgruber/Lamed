import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, of, take } from 'rxjs';
import { TeenBasesService, TeenBaseSummary } from '../../../services/teen-bases.service';

@Component({
  selector: 'app-kpi-abracos',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './kpi-abracos.component.html',
  styleUrl: './kpi-abracos.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiAbracosComponent implements OnInit {
  private readonly teenBases = inject(TeenBasesService);

  readonly summary = signal<TeenBaseSummary | null>(null);

  readonly topUf = computed(() => {
    const counts = this.summary()?.uf_counts ?? {};
    const entries = Object.entries(counts);
    if (entries.length === 0) return '—';
    return entries.reduce((max, entry) => (entry[1] > max[1] ? entry : max))[0];
  });

  ngOnInit(): void {
    this.teenBases
      .getSummary()
      .pipe(
        take(1),
        catchError(() => of(null)),
      )
      .subscribe((summary) => this.summary.set(summary));
  }
}
