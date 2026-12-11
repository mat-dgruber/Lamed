import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface AccordionItem {
  id: string;
  title: string;
  content: string;
}

@Component({
  selector: 'lmd-accordion',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="divide-y divide-[var(--border-subtle)] rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      @for (item of items(); track item.id) {
        <div>
          <h3>
            <button
              type="button"
              [id]="'acc-trigger-' + item.id"
              [attr.aria-expanded]="isExpanded(item.id)"
              [attr.aria-controls]="'acc-panel-' + item.id"
              (click)="toggle(item.id)"
              class="flex min-h-[48px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-base font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
            >
              <span>{{ item.title }}</span>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
                class="shrink-0 transition-transform duration-[var(--dur-base)]"
                [class.rotate-180]="isExpanded(item.id)"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          </h3>

          <div
            role="region"
            [id]="'acc-panel-' + item.id"
            [attr.aria-labelledby]="'acc-trigger-' + item.id"
            [hidden]="!isExpanded(item.id)"
            class="px-5 pb-4 text-sm leading-relaxed text-[var(--text-body)]"
          >
            {{ item.content }}
          </div>
        </div>
      }
    </div>
  `,
})
export class AccordionComponent {
  readonly items = input.required<AccordionItem[]>();
  readonly allowMultiple = input<boolean>(false);
  readonly expandedIds = model<string[]>([]);

  isExpanded(id: string): boolean {
    return this.expandedIds().includes(id);
  }

  toggle(id: string): void {
    const current = this.expandedIds();
    const exists = current.includes(id);

    if (exists) {
      this.expandedIds.set(current.filter((item) => item !== id));
      return;
    }

    if (this.allowMultiple()) {
      this.expandedIds.set([...current, id]);
    } else {
      this.expandedIds.set([id]);
    }
  }
}
