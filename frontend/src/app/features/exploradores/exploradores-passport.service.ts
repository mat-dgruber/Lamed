import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export const EXPLORADORES_PASSPORT_STORAGE_KEY = 'lamed_exploradores_passport_v1';

interface PassportPayload {
  completedStages: Record<string, number[]>;
}

/**
 * Passaporte Local zero-tracking (LGPD Art. 14).
 * Persiste apenas no localStorage do aparelho/navegador — zero rede, zero analytics.
 */
@Injectable({ providedIn: 'root' })
export class ExploradoresPassportService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly state = signal<Record<string, readonly number[]>>({});
  private loaded = false;

  /** Deve ser chamado em afterNextRender no browser para evitar mismatch de hidratação SSR. */
  hydrateFromStorage(): void {
    if (this.loaded || !isPlatformBrowser(this.platformId)) {
      return;
    }
    this.loaded = true;
    try {
      const raw = globalThis.localStorage?.getItem(EXPLORADORES_PASSPORT_STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Partial<PassportPayload> | null;
      if (!parsed || typeof parsed !== 'object' || !parsed.completedStages) {
        return;
      }
      const sanitized: Record<string, readonly number[]> = {};
      for (const [lessonKey, orders] of Object.entries(parsed.completedStages)) {
        if (Array.isArray(orders)) {
          const valid = Array.from(
            new Set(
              orders.filter(
                (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 8,
              ),
            ),
          ).sort((a, b) => a - b);
          if (valid.length > 0) {
            sanitized[lessonKey] = valid;
          }
        }
      }
      this.state.set(sanitized);
    } catch {
      // localStorage indisponível ou JSON inválido: segue operando em memória sem erro.
    }
  }

  isCompleted(lessonKey: string, stageOrder: number): boolean {
    return (this.state()[lessonKey] ?? []).includes(stageOrder);
  }

  completedCount(lessonKey: string): number {
    return (this.state()[lessonKey] ?? []).length;
  }

  toggle(lessonKey: string, stageOrder: number): boolean {
    let added = false;
    this.state.update((prev) => {
      const current = prev[lessonKey] ?? [];
      if (current.includes(stageOrder)) {
        const next = current.filter((n) => n !== stageOrder);
        return { ...prev, [lessonKey]: next };
      }
      added = true;
      return { ...prev, [lessonKey]: [...current, stageOrder].sort((a, b) => a - b) };
    });
    this.persist();
    return added;
  }

  resetLesson(lessonKey: string): void {
    this.state.update((prev) => {
      if (!(lessonKey in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[lessonKey];
      return next;
    });
    this.persist();
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      const payload: PassportPayload = { completedStages: {} };
      for (const [key, val] of Object.entries(this.state())) {
        if (val.length > 0) {
          payload.completedStages[key] = [...val];
        }
      }
      globalThis.localStorage?.setItem(EXPLORADORES_PASSPORT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Quota cheia ou modo privado restrito: mantém estado em memória.
    }
  }
}
