import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import {
  DataColumn,
  LmdCellDirective,
  LmdDataTableComponent,
  LmdPageHeaderComponent,
  LmdRowActionsDirective,
  LmdSelectComponent,
  LmdStatusPillComponent,
  type LmdSelectOption,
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

const ACTION_LABELS: Record<string, string> = {
  create: 'Criar',
  update: 'Atualizar',
  delete: 'Excluir',
  sync: 'Sincronizar',
  import: 'Importar',
  merge: 'Mesclar',
  role_change: 'Alterar papel',
  cache_rebuild: 'Recalcular cache',
};

const RESOURCE_LABELS: Record<string, string> = {
  bundle: 'Material',
  article: 'Artigo',
  video: 'Vídeo',
  teen_base: 'Base Teen',
  hug_request: 'Pedido de abraço',
  storage: 'Armazenamento',
  user_role: 'Papel de usuário',
};

@Component({
  selector: 'lmd-admin-settings',
  standalone: true,
  imports: [
    LmdPageHeaderComponent,
    LmdSelectComponent,
    PillButtonComponent,
    StateViewComponent,
    PaginationComponent,
    ModalComponent,
    LmdDataTableComponent,
    LmdCellDirective,
    LmdRowActionsDirective,
    LmdStatusPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="admin-settings-heading" class="space-y-8">
      <lmd-page-header
        title="Equipe & Histórico"
        headingId="admin-settings-heading"
        subtitle="Gerencie permissões da equipe (administrador ou editor) e acompanhe o histórico de alterações."
      />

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
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label for="role-select-input" class="text-xs font-bold text-[var(--text-muted)]">
              Papel
            </label>
            <lmd-select
              controlId="role-select-input"
              data-testid="role-select-input"
              label="Papel"
              [options]="roleSelectOptions"
              [value]="roleInput()"
              (valueChange)="roleInput.set($any($event))"
            />
          </div>

          <div class="flex items-end">
            <lmd-pill-button
              data-testid="assign-role-btn"
              type="submit"
              variant="amber"
              size="md"
              [disabled]="!targetInput().trim()"
              [loading]="savingRole()"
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
          <lmd-data-table
            [rows]="users()"
            [columns]="userColumns"
            [rowId]="userRowId"
            [scrollable]="false"
            state="success"
            emptyTitle="Nenhum membro autorizado"
          >
            <ng-template lmdCell="user" let-user>
              <div class="font-bold text-[var(--text-primary)]">{{ user.display_name || user.uid }}</div>
              <div class="font-mono text-xs text-[var(--text-muted)]">{{ user.uid }}</div>
            </ng-template>

            <ng-template lmdCell="role" let-user>
              @if (isCurrentUser(user)) {
                <lmd-status-pill tone="success">
                  {{ formatRole(user.role) }} (Você)
                </lmd-status-pill>
              } @else {
                <lmd-select
                  [ariaLabel]="'Alterar papel de ' + (user.email || user.uid)"
                  [options]="roleSelectOptions"
                  [value]="user.role || 'editor'"
                  (valueChange)="changeUserRole(user, $any($event))"
                />
              }
            </ng-template>

            <ng-template lmdRowActions let-user>
              @if (isCurrentUser(user)) {
                <span class="text-xs font-semibold text-[var(--text-muted)]">Conta atual</span>
              } @else {
                <button
                  type="button"
                  [attr.data-testid]="'revoke-role-' + user.uid"
                  (click)="openRevokeModal(user)"
                  class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--status-danger)] px-3 text-xs font-bold text-[var(--status-danger)]"
                >
                  Revogar Acesso
                </button>
              }
            </ng-template>
          </lmd-data-table>
        </lmd-state-view>
      </section>

      <!-- Tabela Paginada de Histórico -->
      <section
        aria-labelledby="audit-logs-heading"
        class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="audit-logs-heading" class="text-lg font-extrabold text-[var(--text-primary)]">
              Histórico de Alterações
            </h2>
            <p class="text-xs text-[var(--text-muted)]">
              Registros de escrita preservando privacidade por identificador anônimo.
            </p>
          </div>

          <div class="flex flex-wrap gap-3">
            <lmd-select
              ariaLabel="Filtrar histórico por ação"
              data-testid="audit-action-filter"
              placeholder="Todas as ações"
              [options]="auditActionSelectOptions"
              [value]="actionFilter()"
              (valueChange)="onActionFilterChange($event)"
            />

            <lmd-select
              ariaLabel="Filtrar histórico por recurso"
              data-testid="audit-resource-filter"
              placeholder="Todos os recursos"
              [options]="auditResourceSelectOptions"
              [value]="resourceFilter()"
              (valueChange)="onResourceFilterChange($event)"
            />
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
          <lmd-data-table
            [rows]="logs()"
            [columns]="logColumns"
            [rowId]="logRowId"
            state="success"
            [paginate]="false"
            emptyTitle="Nenhum registro encontrado"
          >
            <ng-template lmdCell="action" let-log>
              <span class="text-xs font-bold text-[var(--text-primary)]">{{ formatAction(log.action) }}</span>
            </ng-template>

            <ng-template lmdCell="resource" let-log>
              <span class="text-xs text-[var(--text-body)]">{{ formatResource(log.resource_type) }}</span>
            </ng-template>

            <ng-template lmdCell="actor" let-log>
              <span class="font-mono text-xs text-[var(--text-muted)]">{{ log.actor_uid_hash }} ({{ formatRole(log.actor_role) }})</span>
            </ng-template>

            <ng-template lmdCell="date" let-log>
              <span class="tabular-nums text-xs text-[var(--text-muted)]">{{ formatDateTime(log.timestamp) }}</span>
            </ng-template>
          </lmd-data-table>

          <lmd-pagination
            label="Paginação do histórico de alterações"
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
        description="Esta ação remove as permissões administrativas do usuário selecionado."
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
              class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-control)] px-4 text-sm font-bold text-[var(--text-primary)]"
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private usersSubscription?: Subscription;
  private logsSubscription?: Subscription;

  readonly currentUserUid = computed(() => this.adminApi.sessionUser()?.uid ?? null);
  readonly users = signal<readonly AdminUserRoleItem[]>([]);
  readonly usersLoading = signal<boolean>(true);
  readonly usersErrorCode = signal<number | string | null>(null);
  readonly savingRole = signal<boolean>(false);

  readonly targetInput = signal<string>('');
  readonly roleInput = signal<AdminRole>('editor');
  readonly userColumns: readonly DataColumn<AdminUserRoleItem>[] = [
    { id: 'user', header: 'Usuário', value: (u) => u.display_name || u.uid },
    { id: 'email', header: 'E-mail', value: (u) => u.email ?? null },
    { id: 'role', header: 'Papel', value: (u) => u.role ?? 'editor' },
  ];
  readonly userRowId = (user: AdminUserRoleItem): string => user.uid;
  readonly logColumns: readonly DataColumn<AdminAuditLogItem>[] = [
    { id: 'action', header: 'Ação', value: (l) => l.action },
    { id: 'resource', header: 'Recurso', value: (l) => l.resource_type },
    { id: 'resource_id', header: 'ID', value: (l) => l.resource_id },
    { id: 'actor', header: 'Responsável', value: (l) => l.actor_uid_hash },
    { id: 'date', header: 'Data / Hora', align: 'end', value: (l) => l.timestamp },
  ];
  readonly logRowId = (log: AdminAuditLogItem): string => log.id;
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
    this.destroyRef.onDestroy(() => {
      this.usersSubscription?.unsubscribe();
      this.logsSubscription?.unsubscribe();
    });
    this.loadUsers();
    this.loadAuditLogs();
  }

  isCurrentUser(user: AdminUserRoleItem): boolean {
    const selfUid = this.currentUserUid();
    return Boolean(selfUid && user.uid === selfUid);
  }

  formatRole(role?: string | null): string {
    if (role === 'admin') return 'Administrador';
    return 'Editor';
  }

  formatAction(action: string): string {
    return ACTION_LABELS[action] ?? action;
  }

  formatResource(resource: string): string {
    return RESOURCE_LABELS[resource] ?? resource;
  }

  loadUsers(): void {
    this.usersLoading.set(true);
    this.usersErrorCode.set(null);
    this.usersSubscription?.unsubscribe();
    this.usersSubscription = this.adminApi.listAdminUsers().subscribe({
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
    this.logsSubscription?.unsubscribe();
    this.logsSubscription = this.adminApi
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
    if (!target || this.savingRole()) return;

    this.savingRole.set(true);
    this.adminApi.assignUserRole(target, this.roleInput()).subscribe({
      next: (saved) => {
        this.savingRole.set(false);
        this.targetInput.set('');
        this.users.update((list) => {
          const exists = list.some((u) => u.uid === saved.uid);
          return exists ? list.map((u) => (u.uid === saved.uid ? saved : u)) : [saved, ...list];
        });
        this.toast.success(`Papel ${this.formatRole(saved.role)} atribuído com sucesso.`);
      },
      error: () => {
        this.savingRole.set(false);
        this.toast.danger('Não foi possível atribuir o papel.', { durationMs: 0 });
      },
    });
  }

  changeUserRole(user: AdminUserRoleItem, role: AdminRole): void {
    if (this.isCurrentUser(user)) return;
    this.savingRole.set(true);
    this.adminApi.assignUserRole(user.uid, role).subscribe({
      next: (updated) => {
        this.savingRole.set(false);
        this.users.update((list) => list.map((u) => (u.uid === user.uid ? updated : u)));
        this.toast.success(`Papel atualizado para ${this.formatRole(updated.role)}.`);
      },
      error: () => {
        this.savingRole.set(false);
        this.toast.danger('Erro ao atualizar papel do usuário.', { durationMs: 0 });
      },
    });
  }

  openRevokeModal(user: AdminUserRoleItem): void {
    if (this.isCurrentUser(user)) return;
    this.pendingRevokeUser.set(user);
    this.revokeModalOpen.set(true);
  }

  confirmRevokeRole(): void {
    const user = this.pendingRevokeUser();
    if (!user || this.isCurrentUser(user)) return;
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
        this.toast.danger('Não foi possível revogar o acesso.', { durationMs: 0 });
      },
    });
  }

  readonly roleSelectOptions: readonly LmdSelectOption[] = [
    { value: 'editor', label: 'Editor' },
    { value: 'admin', label: 'Administrador' },
  ];

  readonly auditActionSelectOptions: readonly LmdSelectOption[] = [
    { value: '', label: 'Todas as ações' },
    { value: 'create', label: 'Criar' },
    { value: 'update', label: 'Atualizar' },
    { value: 'delete', label: 'Excluir' },
    { value: 'sync', label: 'Sincronizar' },
    { value: 'import', label: 'Importar' },
    { value: 'merge', label: 'Mesclar' },
    { value: 'role_change', label: 'Alterar papel' },
    { value: 'cache_rebuild', label: 'Recalcular cache' },
  ];

  readonly auditResourceSelectOptions: readonly LmdSelectOption[] = [
    { value: '', label: 'Todos os recursos' },
    { value: 'bundle', label: 'Material' },
    { value: 'article', label: 'Artigo' },
    { value: 'video', label: 'Vídeo' },
    { value: 'teen_base', label: 'Base Teen' },
    { value: 'hug_request', label: 'Pedido de abraço' },
    { value: 'storage', label: 'Armazenamento' },
    { value: 'user_role', label: 'Papel de usuário' },
  ];

  onActionFilterChange(input: string | Event): void {
    const value = typeof input === 'string' ? input : (input.target as HTMLSelectElement).value;
    this.actionFilter.set(value);
    this.logsCursorStack.set([]);
    this.logsCurrentCursor.set(undefined);
    this.loadAuditLogs();
  }

  onResourceFilterChange(input: string | Event): void {
    const value = typeof input === 'string' ? input : (input.target as HTMLSelectElement).value;
    this.resourceFilter.set(value);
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
