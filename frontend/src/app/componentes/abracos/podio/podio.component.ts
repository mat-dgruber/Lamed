import { Component, Input } from '@angular/core';
import { TeenBase } from '../../../services/teen-bases.service';

@Component({
  selector: 'app-podio',
  standalone: true,
  imports: [],
  templateUrl: './podio.component.html',
  styleUrl: './podio.component.scss'
})
export class PodioComponent {
  @Input() bases: TeenBase[] = [];

  get totalHugs(): number {
    return this.bases.reduce((acc, b) => acc + b.hugs_count, 0) || 1;
  }

  getPercentage(count: number): number {
    return Math.round((count / this.totalHugs) * 100);
  }
}
