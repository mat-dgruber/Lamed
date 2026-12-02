import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule, X } from 'lucide-angular';
import { TeamMember } from '../../sobre/sobre';

@Component({
  selector: 'app-team-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, LucideAngularModule],
  templateUrl: './team-modal.component.html',
  styleUrl: './team-modal.component.scss'
})
export class TeamModalComponent implements AfterViewInit {
  @Input({ required: true }) member!: TeamMember;
  @Output() readonly closed = new EventEmitter<void>();

  @ViewChild('dialog', { static: true }) private dialog!: ElementRef<HTMLDialogElement>;
  @ViewChild('closeButton', { static: true }) private closeButton!: ElementRef<HTMLButtonElement>;

  readonly icons = { X } as const;
  hasImageError = false;

  ngAfterViewInit(): void {
    // listener no TS: clique no backdrop é conveniência do mouse; teclado fecha com Esc/botão
    this.dialog.nativeElement.addEventListener('click', (e) => this.onBackdropClick(e));
    this.dialog.nativeElement.showModal();
    this.closeButton.nativeElement.focus();
  }

  close(): void {
    this.dialog.nativeElement.close();
  }

  onDialogClose(): void {
    this.closed.emit();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === this.dialog.nativeElement) this.close();
  }

  onImageError(): void {
    this.hasImageError = true;
  }
}
