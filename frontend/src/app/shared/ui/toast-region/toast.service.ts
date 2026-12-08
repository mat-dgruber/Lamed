import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastOptions {
  title?: string;
  tone?: ToastTone;
  durationMs?: number;
}

export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  tone: ToastTone;
  durationMs: number;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly _toasts = signal<ToastItem[]>([]);
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private counter = 0;

  readonly toasts = this._toasts.asReadonly();

  show(message: string, options: ToastOptions = {}): string {
    const id = `lmd-toast-${++this.counter}`;
    const durationMs = options.durationMs ?? 5000;
    const item: ToastItem = {
      id,
      message,
      title: options.title,
      tone: options.tone ?? 'info',
      durationMs,
    };

    this._toasts.update((items) => [...items, item]);

    if (durationMs > 0 && isPlatformBrowser(this.platformId)) {
      const timer = setTimeout(() => this.dismiss(id), durationMs);
      this.timers.set(id, timer);
    }

    return id;
  }

  success(message: string, options: Omit<ToastOptions, 'tone'> = {}): string {
    return this.show(message, { ...options, tone: 'success' });
  }

  info(message: string, options: Omit<ToastOptions, 'tone'> = {}): string {
    return this.show(message, { ...options, tone: 'info' });
  }

  warning(message: string, options: Omit<ToastOptions, 'tone'> = {}): string {
    return this.show(message, { ...options, tone: 'warning' });
  }

  danger(message: string, options: Omit<ToastOptions, 'tone'> = {}): string {
    return this.show(message, { ...options, tone: 'danger' });
  }

  dismiss(id: string): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this._toasts.update((items) => items.filter((item) => item.id !== id));
  }

  dismissLatest(): void {
    const items = this._toasts();
    const latest = items[items.length - 1];
    if (latest) {
      this.dismiss(latest.id);
    }
  }

  clear(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this._toasts.set([]);
  }
}
