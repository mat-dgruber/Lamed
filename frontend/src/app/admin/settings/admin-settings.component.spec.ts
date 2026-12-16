import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastService } from '../../shared/ui';
import {
  AdminApiService,
  AdminAuditLogItem,
  AdminSessionUser,
  AdminUserRoleItem,
} from '../admin-api.service';
import { AdminSettingsComponent } from './admin-settings.component';

const ADMIN_USER: AdminSessionUser = {
  uid: 'admin-1',
  email: 'admin@lamed148.com.br',
  role: 'admin',
  authenticated: true,
};

const MOCK_USERS: AdminUserRoleItem[] = [
  {
    uid: 'admin-1',
    email: 'admin@lamed148.com.br',
    display_name: 'Admin Principal',
    role: 'admin',
  },
  {
    uid: 'editor-1',
    email: 'editor@lamed148.com.br',
    display_name: 'Editora Ana',
    role: 'editor',
  },
];

const MOCK_LOGS: AdminAuditLogItem[] = [
  {
    id: 'log-1',
    actor_uid_hash: 'sha256:8f41c09b221a',
    actor_role: 'admin',
    action: 'create',
    resource_type: 'bundle',
    resource_id: '2026-Q4-L10',
    timestamp: '2026-12-08T17:00:00Z',
  },
  {
    id: 'log-2',
    actor_uid_hash: 'sha256:1b2c3d4e5f60',
    actor_role: 'editor',
    action: 'update',
    resource_type: 'video',
    resource_id: 'yt-101',
    timestamp: '2026-12-08T16:30:00Z',
  },
];

describe('AdminSettingsComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  const setup = async () => {
    await TestBed.configureTestingModule({
      imports: [AdminSettingsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const adminApi = TestBed.inject(AdminApiService);
    adminApi.setSessionUser(ADMIN_USER);

    const toast = TestBed.inject(ToastService);
    toast.clear();

    const fixture = TestBed.createComponent(AdminSettingsComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    return { fixture, httpMock, toast };
  };

  it('loads team roles and assigns a new editor role', async () => {
    const { fixture, httpMock, toast } = await setup();

    httpMock.expectOne('/api/admin/users').flush({ items: MOCK_USERS });
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs')
      .flush({ items: MOCK_LOGS, next_cursor: 'log-2' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('admin@lamed148.com.br');
    expect(el.textContent).toContain('editor@lamed148.com.br');

    const targetInput = el.querySelector('[data-testid="role-target-input"]') as HTMLInputElement;
    targetInput.value = 'novo@lamed148.com.br';
    targetInput.dispatchEvent(new Event('input'));

    const roleHost = el.querySelector('lmd-select[data-testid="role-select-input"]') as HTMLElement;
    (roleHost.querySelector('button[role="combobox"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const editorOpt = Array.from(roleHost.querySelectorAll('[role="option"]')).find((o) =>
      o.textContent?.includes('Editor'),
    ) as HTMLButtonElement;
    editorOpt.click();
    fixture.detectChanges();

    const assignBtn = el.querySelector('[data-testid="assign-role-btn"] button') as HTMLButtonElement;
    assignBtn.click();
    fixture.detectChanges();

    // Ensures no double-submit occurs when clicking the type="submit" button inside <form>
    const assignReq = httpMock.expectOne('/api/admin/users/role');
    expect(assignReq.request.method).toBe('PUT');
    expect(assignReq.request.body).toEqual({ target: 'novo@lamed148.com.br', role: 'editor' });
    assignReq.flush({
      uid: 'editor-2',
      email: 'novo@lamed148.com.br',
      display_name: 'Novo Editor',
      role: 'editor',
    });
    fixture.detectChanges();

    expect(el.textContent).toContain('novo@lamed148.com.br');
    expect(toast.toasts().some((t) => t.tone === 'success')).toBe(true);
    httpMock.verify();
  });

  it('revokes role only after modal confirmation', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne('/api/admin/users').flush({ items: MOCK_USERS });
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs')
      .flush({ items: MOCK_LOGS, next_cursor: null });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const revokeBtn = el.querySelector('[data-testid="revoke-role-editor-1"]') as HTMLButtonElement;
    revokeBtn.click();
    fixture.detectChanges();

    const confirmRevoke = document.body.querySelector(
      '[data-testid="confirm-revoke-role-btn"]',
    ) as HTMLButtonElement;
    expect(confirmRevoke).not.toBeNull();
    confirmRevoke.click();
    fixture.detectChanges();

    const revokeReq = httpMock.expectOne('/api/admin/users/role');
    expect(revokeReq.request.method).toBe('PUT');
    expect(revokeReq.request.body).toEqual({ target: 'editor-1', role: null });
    revokeReq.flush({
      uid: 'editor-1',
      email: 'editor@lamed148.com.br',
      display_name: 'Editora Ana',
      role: null,
    });
    fixture.detectChanges();

    expect(el.textContent).not.toContain('editor@lamed148.com.br');
    httpMock.verify();
  });

  it('filters and paginates audit_logs by action and resource_type without PII', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne('/api/admin/users').flush({ items: MOCK_USERS });
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs')
      .flush({ items: MOCK_LOGS, next_cursor: 'log-2' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('sha256:8f41c09b221a');

    const actionHost = el.querySelector('lmd-select[data-testid="audit-action-filter"]') as HTMLElement;
    (actionHost.querySelector('button[role="combobox"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const createOpt = Array.from(actionHost.querySelectorAll('[role="option"]')).find((o) =>
      o.textContent?.includes('Criar'),
    ) as HTMLButtonElement;
    createOpt.click();
    fixture.detectChanges();

    const filteredReq = httpMock.expectOne(
      (r) => r.url === '/api/admin/audit-logs' && r.params.get('action') === 'create',
    );
    filteredReq.flush({ items: [MOCK_LOGS[0]], next_cursor: 'log-1' });
    fixture.detectChanges();

    const nextPageBtn = el.querySelector('lmd-pagination button[data-dir="next"]') as HTMLButtonElement;
    expect(nextPageBtn.disabled).toBe(false);
    nextPageBtn.click();
    fixture.detectChanges();

    const page2Req = httpMock.expectOne(
      (r) =>
        r.url === '/api/admin/audit-logs' &&
        r.params.get('action') === 'create' &&
        r.params.get('start_after_id') === 'log-1',
    );
    page2Req.flush({ items: [], next_cursor: null });
    fixture.detectChanges();
    httpMock.verify();
  });

  it('handles role updates, resource filter, previous audit page and error states', async () => {
    const { fixture, httpMock, toast } = await setup();

    httpMock
      .expectOne('/api/admin/users')
      .flush({ detail: 'Erro' }, { status: 503, statusText: 'Service Unavailable' });
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    comp.loadUsers();
    httpMock.expectOne('/api/admin/users').flush({ items: MOCK_USERS });

    comp.loadAuditLogs();
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs')
      .flush({ items: MOCK_LOGS, next_cursor: 'log-2' });
    fixture.detectChanges();

    comp.changeUserRole(MOCK_USERS[1], 'admin');
    httpMock.expectOne('/api/admin/users/role').flush({ ...MOCK_USERS[1], role: 'admin' });

    comp.changeUserRole(MOCK_USERS[1], 'editor');
    httpMock
      .expectOne('/api/admin/users/role')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    comp.onResourceFilterChange({ target: { value: 'video' } } as unknown as Event);
    httpMock
      .expectOne(
        (r) => r.url === '/api/admin/audit-logs' && r.params.get('resource_type') === 'video',
      )
      .flush({ items: [MOCK_LOGS[1]], next_cursor: 'log-2' });

    comp.onLogsNextPage();
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs' && r.params.get('start_after_id') === 'log-2')
      .flush({ items: [], next_cursor: null });

    comp.onLogsPreviousPage();
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs' && !r.params.has('start_after_id'))
      .flush({ items: [MOCK_LOGS[1]], next_cursor: null });

    comp.openRevokeModal(MOCK_USERS[1]);
    comp.confirmRevokeRole();
    httpMock
      .expectOne('/api/admin/users/role')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Error' });

    expect(comp.formatDateTime('')).toBe('—');
    expect(comp.formatDateTime('invalid')).toBe('invalid');
    expect(toast.toasts().some((t) => t.tone === 'danger')).toBe(true);
    httpMock.verify();
  });

  it('renders team users through lmd-data-table with role pill', async () => {
    const { fixture, httpMock } = await setup();
    httpMock.expectOne('/api/admin/users').flush({ items: MOCK_USERS });
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs')
      .flush({ items: MOCK_LOGS, next_cursor: 'log-2' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('lmd-data-table')).not.toBeNull();
    expect(el.querySelector('lmd-data-table lmd-status-pill')).not.toBeNull();
    httpMock.verify();
  });

  it('blocks self-role-change and self-revocation for the logged-in admin', async () => {
    const { fixture, httpMock } = await setup();
    httpMock.expectOne('/api/admin/users').flush({ items: MOCK_USERS });
    httpMock
      .expectOne((r) => r.url === '/api/admin/audit-logs')
      .flush({ items: MOCK_LOGS, next_cursor: null });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="revoke-role-admin-1"]')).toBeNull();
    expect(el.textContent).toContain('Administrador (Você)');

    const comp = fixture.componentInstance;
    comp.changeUserRole(MOCK_USERS[0], 'editor');
    comp.openRevokeModal(MOCK_USERS[0]);
    expect(comp.revokeModalOpen()).toBe(false);
    httpMock.expectNone('/api/admin/users/role');
    httpMock.verify();
  });

  it('renders the page title through the shared lmd-page-header', async () => {
    const { fixture } = await setup();
    fixture.detectChanges();

    const heading = (fixture.nativeElement as HTMLElement).querySelector('lmd-page-header h1#admin-settings-heading');
    expect(heading?.textContent?.trim()).toBe('Equipe & Histórico');
  });
});
