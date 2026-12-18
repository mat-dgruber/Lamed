import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  forwardRef,
  HostListener,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface LmdSelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

let nextSelectId = 0;

@Component({
  selector: 'lmd-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => LmdSelectComponent),
      multi: true,
    },
  ],
  styles: `
    :host {
      display: block;
      position: relative;
    }

    .lmd-select-trigger {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      width: 100%;
      min-height: 44px;
      padding: 0.5rem 0.9rem;
      border-radius: 1rem;
      border: 1px solid var(--border-strong);
      background-color: var(--bg-surface);
      color: var(--text-primary);
      font-size: 0.875rem;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
      transition: border-color 150ms ease, box-shadow 150ms ease;
    }

    .lmd-select-trigger:focus-visible {
      outline: 2px solid var(--border-focus);
      outline-offset: 2px;
    }

    .lmd-select-trigger[aria-disabled='true'] {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .lmd-select-listbox {
      position: absolute;
      left: 0;
      right: 0;
      top: calc(100% + 0.35rem);
      z-index: var(--z-dropdown, 200);
      max-height: 16rem;
      overflow-y: auto;
      padding: 0.35rem;
      border-radius: 1rem;
      border: 1px solid var(--border-strong);
      background-color: var(--bg-surface);
      box-shadow: var(--shadow-card);
    }

    .lmd-select-option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      min-height: 44px;
      padding: 0.5rem 0.75rem;
      border-radius: 0.75rem;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--text-primary);
      cursor: pointer;
      text-align: left;
      background: transparent;
      border: 0;
    }

    .lmd-select-option:hover,
    .lmd-select-option[data-active='true'] {
      background-color: var(--bg-surface-warm);
    }

    .lmd-select-option[aria-selected='true'],
    .lmd-select-option[aria-selected='true']:hover,
    .lmd-select-option[aria-selected='true'][data-active='true'] {
      background-color: var(--brand-action);
      color: var(--text-on-action);
    }
  `,
  template: `
    <div class="relative w-full">
      <button
        type="button"
        role="combobox"
        [id]="controlId()"
        class="lmd-select-trigger min-h-[44px]"
        [attr.aria-label]="ariaLabel() || label() || placeholder()"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="listboxId"
        [attr.aria-activedescendant]="activeOptionId()"
        [attr.aria-invalid]="ariaInvalid() ? 'true' : null"
        [attr.aria-describedby]="ariaDescribedBy() || null"
        [attr.aria-disabled]="isDisabled() ? 'true' : null"
        [disabled]="isDisabled()"
        (click)="toggle()"
        (keydown)="onKeydown($event)"
      >
        <span class="truncate">{{ selectedLabel() }}</span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          class="shrink-0 transition-transform"
          [class.rotate-180]="open()"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      @if (open()) {
        <div
          [id]="listboxId"
          role="listbox"
          [attr.aria-label]="ariaLabel() || label() || 'Opções'"
          class="lmd-select-listbox"
        >
          @for (opt of normalizedOptions(); track opt.value; let idx = $index) {
            <button
              type="button"
              role="option"
              [id]="optionId(idx)"
              class="lmd-select-option"
              [attr.aria-selected]="opt.value === currentValue()"
              [attr.data-active]="idx === activeIndex()"
              [disabled]="opt.disabled"
              (click)="selectOption(opt)"
            >
              <span class="truncate">{{ opt.label }}</span>
              @if (opt.value === currentValue()) {
                <span aria-hidden="true" class="ml-2 text-xs font-black">✓</span>
              }
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class LmdSelectComponent implements ControlValueAccessor {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly instanceId = ++nextSelectId;

  readonly options = input<readonly (LmdSelectOption | string)[]>([]);
  readonly normalizedOptions = computed<readonly LmdSelectOption[]>(() =>
    this.options().map((opt) => (typeof opt === 'string' ? { value: opt, label: opt } : opt)),
  );
  readonly label = input('');
  readonly ariaLabel = input('');
  readonly placeholder = input('Selecione...');
  readonly controlId = input(`lmd-select-${this.instanceId}`);
  readonly disabled = input(false);
  readonly ariaInvalid = input(false);
  readonly ariaDescribedBy = input<string | null>(null);
  readonly value = model<string>('');
  readonly valueChange = output<string>();

  readonly open = signal(false);
  readonly activeIndex = signal(0);
  private readonly cvaDisabled = signal(false);

  readonly listboxId = `lmd-select-list-${this.instanceId}`;

  readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());
  readonly currentValue = computed(() => this.value() ?? '');

  readonly selectedLabel = computed(() => {
    const current = this.currentValue();
    const match = this.normalizedOptions().find((opt) => opt.value === current);
    return match ? match.label : this.placeholder();
  });

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  optionId(index: number): string {
    return `${this.listboxId}-opt-${index}`;
  }

  activeOptionId(): string | null {
    const opts = this.normalizedOptions();
    if (!this.open() || opts.length === 0) {
      return null;
    }
    return this.optionId(this.activeIndex());
  }

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  toggle(): void {
    if (this.isDisabled()) {
      return;
    }
    const next = !this.open();
    this.open.set(next);
    if (next) {
      const idx = this.normalizedOptions().findIndex((opt) => opt.value === this.currentValue());
      this.activeIndex.set(idx >= 0 ? idx : 0);
    } else {
      this.onTouched();
    }
  }

  selectOption(opt: LmdSelectOption): void {
    if (opt.disabled) {
      return;
    }
    this.value.set(opt.value);
    this.onChange(opt.value);
    this.onTouched();
    this.valueChange.emit(opt.value);
    this.open.set(false);
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.isDisabled()) {
      return;
    }
    const opts = this.normalizedOptions();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.open()) {
        this.open.set(true);
        return;
      }
      if (opts.length > 0) {
        this.activeIndex.update((i) => (i + 1) % opts.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open()) {
        this.open.set(true);
        return;
      }
      if (opts.length > 0) {
        this.activeIndex.update((i) => (i - 1 + opts.length) % opts.length);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!this.open()) {
        this.toggle();
      } else if (opts[this.activeIndex()]) {
        this.selectOption(opts[this.activeIndex()]);
      }
    } else if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      this.open.set(false);
      this.onTouched();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
      this.onTouched();
    }
  }
}
