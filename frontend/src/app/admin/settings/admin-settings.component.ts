import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  ModalComponent,
  PaginationComponent,
  PillButtonComponent,
  StateViewComponent,
  ToastService,
  ViewState,
} from '../../shared/ui';
import {
  AdminApiService,
  AdminAuditLogItem,
  AdminRole,
  AdminUserRoleItem,
} from '../admin-api.service';

@Component({
  selector: 'lmd-admin-settings',
  standalone: true,
  imports: [PillButtonComponent, StateViewComponent, PaginationComponent, ModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .admin-table-wrap {
      display: none;
    }

    .admin-cards-wrap {
      display: grid;
      gap: 0.875rem;
      grid-template-columns: 1fr;
    }

    @media (min-width: 700px) {
      .admin-table-wrap {
        display: block;
      }

      .admin-cards-wrap {
        display: none;
      }
    }
  `,
  template: `
    <section aria-labelledby="admin-settings-heading" class="space-y-8">
      <header class="space-y-1">
        <h1 id="admin-settings-heading" class="text-2xl font-extrabold text-[var(--text-primary)]">
          Equipe, Papéis RBAC &amp; Auditoria
        </h1>
        <p class="text-sm text-[var(--text-muted)]">
          Gerencie Custom Claims (<code class="font-mono text-xs">admin</code> /
          <code class="font-mono text-xs">editor</code>) e inspecione os logs de escrita sem PII.
        </p>
      </header>

      <!-- Gestão de Papéis -->
      <section
        aria-labelledby="roles-section-heading"
        class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      >
        <h2 id="roles-section-heading" class="text-lg font-extrabold text-[var(--text-primary)]">
          Usuários Autorizados
        </h2>

        <form (submit)="onAssignRole($event)" class="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <div class="flex flex-col gap-1">
            <label for="role-target-input" class="text-xs font-bold text-[var(--text-muted)]">
              E-mail ou UID do usuário *
            </label>
            <input
              id="role-target-input"
              data-testid="role-target-input"
              type="text"
              [value]="targetInput()"
              (input)="targetInput.set($any($event.target).value)"
              placeholder="editor@lamed148.com.br"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label for="role-select-input" class="text-xs font-bold text-[var(--text-muted)]">
              Papel
            </label>
            <select
              id="role-select-input"
              data-testid="role-select-input"
              [value]="roleInput()"
              (change)="roleInput.set($any($event.target).value)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)]"
            >
              <option value="editor">editor</option>
              <option value="admin">admin</option>
            </select>
          </div>

          <div class="flex items-end">
            <lmd-pill-button
              data-testid="assign-role-btn"
              type="submit"
              variant="amber"
              size="md"
              [disabled]="!targetInput().trim()"
              [loading]="savingRole()"
              (clicked)="onAssignRole($event)"
            >
              Atribuir Papel
            </lmd-pill-button>
          </div>
        </form>

        <lmd-state-view
          [state]="usersViewState()"
          skeletonVariant="line"
          [skeletonCount]="3"
          emptyTitle="Nenhum membro autorizado"
          [errorCode]="usersErrorCode()"
          (retry)="loadUsers()"
        >
          <div class="admin-table-wrap overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
            <table class="w-full border-collapse text-left text-sm">
              <thead class="bg-[var(--bg-surface-warm)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
                <tr class="border-b border-[var(--border-subtle)]">
                  <th scope="col" class="px-4 py-3 text-left font-bold">Usuário</th>
                  <th scope="col" class="px-4 py-3 text-left font-bold">E-mail</th>
                  <th scope="col" class="px-4 py-3 text-left font-bold">Papel</th>
                  <th scope="col" class="px-4 py-3 text-right font-bold">Ações</th>
                </tr>
              </thead>
              <tbody>
                @for (user of users(); track user.uid) {
                  <tr class="border-b border-[var(--border-subtle)] hover:bg-[var(--bg-surface-warm)]/60">
                    <td class="px-4 py-3">
                      <div class="font-bold text-[var(--text-primary)]">
                        {{ user.display_name || user.uid }}
                      </div>
                      <div class="font-mono text-xs text-[var(--text-muted)]">{{ user.uid }}</div>
                    </td>
                    <td class="px-4 py-3 text-sm text-[var(--text-body)]">
                      {{ user.email || '—' }}
                    </td>
                    <td class="px-4 py-3">
                      <select
                        [attr.aria-label]="'Alterar papel de ' + (user.email || user.uid)"
                        [value]="user.role || 'editor'"
                        (change)="changeUserRole(user, $any($event.target).value)"
                        class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)]"
                      >
                        <option value="editor">editor</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td class="px-4 py-3 text-right">
                      <button
                        type="button"
                        [attr.data-testid]="'revoke-role-' + user.uid"
                        (click)="openRevokeModal(user)"
                        class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--status-danger)] px-3 text-xs font-bold text-[var(--status-danger)]"
                      >
                        Revogar Acesso
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="admin-cards-wrap">
            @for (user of users(); track user.uid) {
              <article
                data-testid="user-mobile-card"
                class="space-y-3 rounded-xl border border-[var(--border-subtle)] p-4"
              >
                <div>
                  <div class="font-bold text-[var(--text-primary)]">{{ user.display_name || user.uid }}</div>
                  <div class="text-xs text-[var(--text-muted)]">{{ user.email || user.uid }}</div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="rounded-full border border-[var(--border-strong)] px-3 py-1 text-xs font-bold">
                    {{ user.role }}
                  </span>
                  <button
                    type="button"
                    (click)="openRevokeModal(user)"
                    class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--status-danger)] px-3 text-xs font-bold text-[var(--status-danger)]"
                  >
                    Revogar Acesso
                  </button>
                </div>
              </article>
            }
          </div>
        </lmd-state-view>
      </section>

      <!-- Tabela Paginada de Audit Logs -->
      <section
        aria-labelledby="audit-logs-heading"
        class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="audit-logs-heading" class="text-lg font-extrabold text-[var(--text-primary)]">
              Trilha de Auditoria (<code class="font-mono">audit_logs</code>)
            </h2>
            <p class="text-xs text-[var(--text-muted)]">
              Eventos registrados sem PII usando <code class="font-mono">actor_uid_hash</code>.
            </p>
          </div>

          <div class="flex flex-wrap gap-3">
            <select
              aria-label="Filtrar audit_logs por ação"
              data-testid="audit-action-filter"
              [value]="actionFilter()"
              (change)="onActionFilterChange($event)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)]"
            >
              <option value="">Todas as ações</option>
              <option value="create">create</option>
              <option value="update">update</option>
              <option value="delete">delete</option>
              <option value="sync">sync</option>
              <option value="import">import</option>
              <option value="merge">merge</option>
              <option value="role_change">role_change</option>
              <option value="cache_rebuild">cache_rebuild</option>
            </select>

            <select
              aria-label="Filtrar audit_logs por recurso"
              data-testid="audit-resource-filter"
              [value]="resourceFilter()"
              (change)="onResourceFilterChange($event)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)]"
            >
              <option value="">Todos os recursos</option>
              <option value="bundle">bundle</option>
              <option value="article">article</option>
              <option value="video">video</option>
              <option value="teen_base">teen_base</option>
              <option value="hug_request">hug_request</option>
              <option value="storage">storage</option>
              <option value="user_role">user_role</option>
            </select>
          </div>
        </div>

        <lmd-state-view
          [state]="logsViewState()"
          skeletonVariant="line"
          [skeletonCount]="4"
          emptyTitle="Nenhum evento encontrado"
          emptyDescription="Ajuste os filtros de ação ou recurso."
          [errorCode]="logsErrorCode()"
          (retry)="loadAuditLogs()"
        >
          <div class="admin-table-wrap overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
            <table class="w-full border-collapse text-left text-sm">
              <thead class="bg-[var(--bg-surface-warm)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
                <tr class="border-b border-[var(--border-subtle)]">
                  <th scope="col" class="px-4 py-3 text-left font-bold">Ação</th>
                  <th scope="col" class="px-4 py-3 text-left font-bold">Recurso</th>
                  <th scope="col" class="px-4 py-3 text-left font-bold">ID Recurso</th>
                  <th scope="col" class="px-4 py-3 text-left font-bold">Ator (UID Hash)</th>
                  <th scope="col" class="px-4 py-3 text-right font-bold">Data / Hora</th>
                </tr>
              </thead>
              <tbody>
                @for (log of logs(); track log.id) {
                  <tr class="border-b border-[var(--border-subtle)] hover:bg-[var(--bg-surface-warm)]/60">
                    <td class="px-4 py-3 font-mono text-xs font-bold text-[var(--text-primary)]">
                      {{ log.action }}
                    </td>
                    <td class="px-4 py-3 text-xs text-[var(--text-body)]">{{ log.resource_type }}</td>
                    <td class="tabular-nums px-4 py-3 font-mono text-xs text-[var(--text-body)]">
                      {{ log.resource_id }}
                    </td>
                    <td class="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">
                      {{ log.actor_uid_hash }} ({{ log.actor_role }})
                    </td>
                    <td class="tabular-nums px-4 py-3 text-right text-xs text-[var(--text-muted)]">
                      {{ formatDateTime(log.timestamp) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="admin-cards-wrap">
            @for (log of logs(); track log.id) {
              <article
                data-testid="audit-mobile-card"
                class="space-y-1.5 rounded-xl border border-[var(--border-subtle)] p-4 text-xs"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono font-bold text-[var(--text-primary)]">
                    {{ log.action }} · {{ log.resource_type }}
                  </span>
                  <span class="tabular-nums text-[var(--text-muted)]">
                    {{ formatDateTime(log.timestamp) }}
                  </span>
                </div>
                <div class="font-mono text-[var(--text-body)]">ID: {{ log.resource_id }}</div>
                <div class="font-mono text-[var(--text-muted)]">
                  {{ log.actor_uid_hash }} ({{ log.actor_role }})
                </div>
              </article>
            }
          </div>

          <lmd-pagination
            label="Paginação de audit_logs"
            [hasPrevious]="logsCursorStack().length > 0"
            [hasNext]="!!logsNextCursor()"
            [loading]="logsLoading()"
            [pageInfo]="'Página ' + (logsCursorStack().length + 1)"
            (previous)="onLogsPreviousPage()"
            (next)="onLogsNextPage()"
          />
        </lmd-state-view>
      </section>

      <lmd-modal
        [open]="revokeModalOpen()"
        (openChange)="revokeModalOpen.set($event)"
        title="Revogar Acesso Administrativo"
        description="Esta ação remove as Custom Claims do usuário selecionado."
        size="sm"
      >
        <div class="space-y-4">
          @if (pendingRevokeUser(); as targetUser) {
            <p class="text-sm text-[var(--text-body)]">
              Confirmar revogação do acesso de
              <strong>{{ targetUser.email || targetUser.uid }}</strong>?
            </p>
          }

          <div class="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              (click)="revokeModalOpen.set(false)"
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-sm font-bold text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="confirm-revoke-role-btn"
              [disabled]="savingRole()"
              (click)="confirmRevokeRole()"
              class="min-h-[44px] rounded-[var(--pill-radius)] bg-[var(--brand-accent)] px-4 text-sm font-bold text-[var(--text-on-wine)]"
            >
              Revogar
            </button>
          </div>
        </div>
      </lmd-modal>
    </section>
  `,
})
export class AdminSettingsComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly users = signal<readonly AdminUserRoleItem[]>([]);
  readonly usersLoading = signal<boolean>(true);
  readonly usersErrorCode = signal<number | string | null>(null);
  readonly savingRole = signal<boolean>(false);

  readonly targetInput = signal<string>('');
  readonly roleInput = signal<AdminRole>('editor');
  readonly revokeModalOpen = signal<boolean>(false);
  readonly pendingRevokeUser = signal<AdminUserRoleItem | null>(null);

  readonly logs = signal<readonly AdminAuditLogItem[]>([]);
  readonly logsLoading = signal<boolean>(true);
  readonly logsErrorCode = signal<number | string | null>(null);
  readonly actionFilter = signal<string>('');
  readonly resourceFilter = signal<string>('');
  readonly logsCursorStack = signal<readonly string[]>([]);
  readonly logsCurrentCursor = signal<string | undefined>(undefined);
  readonly logsNextCursor = signal<string | null>(null);

  readonly usersViewState = computed<ViewState>(() => {
    if (this.usersLoading()) return 'loading';
    if (this.usersErrorCode() !== null) return 'error';
    if (this.users().length === 0) return 'empty';
    return 'success';
  });

  readonly logsViewState = computed<ViewState>(() => {
    if (this.logsLoading()) return 'loading';
    if (this.logsErrorCode() !== null) return 'error';
    if (this.logs().length === 0) return 'empty';
    return 'success';
  });

  ngOnInit(): void {
    this.loadUsers();
    this.loadAuditLogs();
  }

  loadUsers(): void {
    this.usersLoading.set(true);
    this.usersErrorCode.set(null);
    this.adminApi.listAdminUsers().subscribe({
      next: (res) => {
        this.users.set(res.items ?? []);
        this.usersLoading.set(false);
      },
      error: (err: unknown) => {
        this.usersLoading.set(false);
        const httpErr = err instanceof HttpErrorResponse ? err : null;
        this.usersErrorCode.set(httpErr?.status || 500);
      },
    });
  }

  loadAuditLogs(): void {
    this.logsLoading.set(true);
    this.logsErrorCode.set(null);
    this.adminApi
      .listAuditLogs({
        action: this.actionFilter() || undefined,
        resource_type: this.resourceFilter() || undefined,
        limit: 20,
        start_after_id: this.logsCurrentCursor(),
      })
      .subscribe({
        next: (res) => {
          this.logs.set(res.items ?? []);
          this.logsNextCursor.set(res.next_cursor ?? null);
          this.logsLoading.set(false);
        },
        error: (err: unknown) => {
          this.logsLoading.set(false);
          const httpErr = err instanceof HttpErrorResponse ? err : null;
          this.logsErrorCode.set(httpErr?.status || 500);
        },
      });
  }

  onAssignRole(event: Event): void {
    event.preventDefault();
    const target = this.targetInput().trim();
    if (!target) return;

    this.savingRole.set(true);
    this.adminApi.assignUserRole(target, this.roleInput()).subscribe({
      next: (saved) => {
        this.savingRole.set(false);
        this.targetInput.set('');
        this.users.update((list) => {
          const exists = list.some((u) => u.uid === saved.uid);
          return exists ? list.map((u) => (u.uid === saved.uid ? saved : u)) : [saved, ...list];
        });
        this.toast.success(`Papel ${saved.role} atribuído com sucesso.`);
      },
      error: () => {
        this.savingRole.set(false);
        this.toast.danger('Não foi possível atribuir o papel.');
      },
    });
  }

  changeUserRole(user: AdminUserRoleItem, role: AdminRole): void {
    this.savingRole.set(true);
    this.adminApi.assignUserRole(user.uid, role).subscribe({
      next: (updated) => {
        this.savingRole.set(false);
        this.users.update((list) => list.map((u) => (u.uid === user.uid ? updated : u)));
        this.toast.success(`Papel atualizado para ${updated.role}.`);
      },
      error: () => {
        this.savingRole.set(false);
        this.toast.danger('Erro ao atualizar papel do usuário.');
      },
    });
  }

  openRevokeModal(user: AdminUserRoleItem): void {
    this.pendingRevokeUser.set(user);
    this.revokeModalOpen.set(true);
  }

  confirmRevokeRole(): void {
    const user = this.pendingRevokeUser();
    if (!user) return;
    this.savingRole.set(true);
    this.adminApi.assignUserRole(user.uid, null).subscribe({
      next: () => {
        this.savingRole.set(false);
        this.revokeModalOpen.set(false);
        this.pendingRevokeUser.set(null);
        this.users.update((list) => list.filter((u) => u.uid !== user.uid));
        this.toast.success('Acesso revogado.');
      },
      error: () => {
        this.savingRole.set(false);
        this.toast.danger('Não foi possível revogar o acesso.');
      },
    });
  }

  onActionFilterChange(event: Event): void {
    this.actionFilter.set((event.target as HTMLSelectElement).value);
    this.logsCursorStack.set([]);
    this.logsCurrentCursor.set(undefined);
    this.loadAuditLogs();
  }

  onResourceFilterChange(event: Event): void {
    this.resourceFilter.set((event.target as HTMLSelectElement).value);
    this.logsCursorStack.set([]);
    this.logsCurrentCursor.set(undefined);
    this.loadAuditLogs();
  }

  onLogsNextPage(): void {
    const next = this.logsNextCursor();
    if (!next) return;
    this.logsCursorStack.update((s) => [...s, this.logsCurrentCursor() ?? '']);
    this.logsCurrentCursor.set(next);
    this.loadAuditLogs();
  }

  onLogsPreviousPage(): void {
    const stack = this.logsCursorStack();
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];
    this.logsCursorStack.set(stack.slice(0, -1));
    this.logsCurrentCursor.set(prev || undefined);
    this.loadAuditLogs();
  }

  formatDateTime(iso: string): string {
    if (!iso) return '—';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString('pt-BR');
  }
}
