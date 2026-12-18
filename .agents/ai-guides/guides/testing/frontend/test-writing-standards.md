# Padrões de Escrita de Testes Frontend (Angular 21+ Standalone com Vitest; Jasmine legado)

> O Angular CLI usa Vitest como runner padrão em projetos novos (https://angular.dev/guide/testing/migrating-to-vitest, acesso em 2026-12-07). Os exemplos usam a API do Vitest. Projetos Karma/Jasmine legados: `ng generate @schematics/angular:refactor-jasmine-vitest` (experimental; revise o diff).
>
> | Jasmine (legado) | Vitest |
> | :--- | :--- |
> | `jasmine.createSpyObj('S', ['m'])` | `{ m: vi.fn() }` (tipo `Mock` de `vitest`) |
> | `spy.and.returnValue(x)` | `spy.mockReturnValue(x)` |
> | `spyOn(obj, 'm')` | `vi.spyOn(obj, 'm')` |
> | `toBeTrue()` | `toBe(true)` |
> | `fail('msg')` | `expect.fail('msg')` |
>
> Fonte: https://vitest.dev/api/vi.html e https://vitest.dev/api/expect.html (acesso em 2026-12-07).

## Estrutura Obrigatória (Padrão AAA)

Todo teste frontend deve seguir rigorosamente a estrutura **Arrange, Act, Assert**:

1. **Arrange (Preparação)**: Configura o estado inicial, inicializa mocks, define retornos esperados e prepara o contexto de injeção (`TestBed`).
2. **Act (Execução)**: Invoca o método sob teste, despacha eventos no DOM ou altera valores de signals.
3. **Assert (Verificação)**: Assegura que o resultado gerado, estado computado ou elemento de interface corresponde exatamente ao esperado.

```typescript
describe('UserService', () => {
  let service: UserService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        UserService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(UserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('deve buscar lista de usuarios ativos com sucesso', () => {
    // Arrange
    const mockUsers = [
      { id: 1, name: 'Alice Silva', email: 'alice@example.com', active: true }
    ];

    // Act — captura o valor fora do subscribe: se nada for emitido, o teste falha
    let users: typeof mockUsers | undefined;
    service.getUsers().subscribe((u) => (users = u));

    const req = httpMock.expectOne('/api/v1/users');
    expect(req.request.method).toBe('GET');
    req.flush(mockUsers);

    // Assert
    expect(users).toHaveLength(1);
    expect(users?.[0].name).toBe('Alice Silva');
  });
});
```

---

## Convenções de Nomenclatura e Estrutura

### 1. Suítes de Teste (`describe`)
- Identifique a unidade sob teste pelo seu nome canônico:
  - `describe('UserService', () => { ... })`
  - `describe('UserCardComponent', () => { ... })`
  - `describe('authGuard', () => { ... })`
  - `describe('authInterceptor', () => { ... })`

### 2. Casos de Teste (`it`)
- Descreva o comportamento funcional esperado em Português do Brasil:
  - `it('deve autenticar usuario e emitir estado logado', () => { ... })`
  - `it('deve renderizar mensagem de erro quando requisicao falhar com status 404', () => { ... })`
  - `it('deve desabilitar botao de submissao enquanto formulario for invalido', () => { ... })`
  - `it('deve recalcular valor computado quando signal dependente for alterado', () => { ... })`

### 3. Nomenclatura de Arquivos
- Arquivos de teste devem ser co-localizados junto ao arquivo de código correspondente:
  - `user.service.ts` -> `user.service.spec.ts`
  - `user-card.component.ts` -> `user-card.component.spec.ts`
  - `auth.guard.ts` -> `auth.guard.spec.ts`
  - `auth.interceptor.ts` -> `auth.interceptor.spec.ts`

---

## Testando Serviços HTTP Reativos

Utilize `provideHttpClientTesting()` e `HttpTestingController` para simular requisições e respostas HTTP de forma síncrona e determinística.

### Cenário de Sucesso e Parâmetros de Query

```typescript
describe('ProductService', () => {
  let service: ProductService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ProductService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(ProductService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('deve enviar parametros de filtro na busca de produtos', () => {
    service.searchProducts({ category: 'hardware', page: 1 }).subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/v1/products' && r.params.has('category'));
    expect(req.request.params.get('category')).toBe('hardware');
    expect(req.request.params.get('page')).toBe('1');
    req.flush({ items: [], total: 0 });
  });
});
```

### Tratamento de Erros HTTP

```typescript
it('deve propagar erro amigavel quando API retornar status 500', () => {
  let errorMessage = '';

  service.getProductById(99).subscribe({
    next: () => expect.fail('Deveria ter falhado com erro 500'),
    error: (err) => {
      errorMessage = err.message;
    }
  });

  const req = httpMock.expectOne('/api/v1/products/99');
  req.flush({ error: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });

  expect(errorMessage).toContain('Falha ao consultar produto');
});
```

---

## Testando Signals e Estado Reativo

Signals síncronos (`signal()`, `computed()`) podem ser testados diretamente, enquanto `effect()` é processado com `TestBed.tick()` (`TestBed.flushEffects()` está deprecado — https://angular.dev/api/core/testing/TestBed, acesso em 2026-12-07).

### Testando `signal` e `computed`

```typescript
describe('CartStore', () => {
  it('deve recalcular total computado quando itens forem adicionados ao carrinho', () => {
    const store = new CartStore();
    expect(store.totalPrice()).toBe(0);

    store.addItem({ id: 1, name: 'Mouse', price: 150, quantity: 2 });

    expect(store.totalItems()).toBe(2);
    expect(store.totalPrice()).toBe(300);
  });
});
```

### Testando `effect` com `TestBed.tick()`

```typescript
describe('ThemeService', () => {
  it('deve sincronizar classe no DOM via effect quando signal de tema mudar', () => {
    TestBed.configureTestingModule({
      providers: [ThemeService]
    });

    const service = TestBed.inject(ThemeService);
    service.setDarkMode(true);
    TestBed.tick();

    expect(document.documentElement.classList.contains('dark-theme')).toBe(true);
  });
});
```

### Interoperabilidade RxJS e Signals com `TestBed.runInInjectionContext`

```typescript
describe('LiveCounterService', () => {
  it('deve converter observable em signal com valor inicial no contexto de injecao', () => {
    TestBed.configureTestingModule({});

    TestBed.runInInjectionContext(() => {
      const trigger$ = new BehaviorSubject<number>(10);
      const countSignal = toSignal(trigger$, { initialValue: 0 });

      expect(countSignal()).toBe(10);
      trigger$.next(25);
      expect(countSignal()).toBe(25);
    });
  });
});
```

---

## Testando Componentes Standalone

Componentes Standalone devem ser declarados no array `imports` do `TestBed.configureTestingModule`.

```typescript
@Component({
  selector: 'app-button',
  standalone: true,
  template: `
    <button [disabled]="disabled()" (click)="handleClick()">
      <ng-content></ng-content>
    </button>
  `
})
export class ButtonComponent {
  disabled = input<boolean>(false);
  clicked = output<void>();

  handleClick(): void {
    if (!this.disabled()) {
      this.clicked.emit();
    }
  }
}

describe('ButtonComponent', () => {
  let fixture: ComponentFixture<ButtonComponent>;
  let component: ButtonComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ButtonComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ButtonComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('deve emitir evento de clique quando o botao nao estiver desabilitado', () => {
    let emitted = false;
    component.clicked.subscribe(() => (emitted = true));

    const buttonEl = fixture.nativeElement.querySelector('button');
    buttonEl.click();

    expect(emitted).toBe(true);
  });

  it('deve respeitar signal input de disabled no DOM', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    const buttonEl = fixture.nativeElement.querySelector('button');
    expect(buttonEl.disabled).toBe(true);
  });
});
```

---

## Testando Functional Route Guards (`CanActivateFn`)

Guards funcionais utilizam `TestBed.runInInjectionContext` para resolver dependências sem a necessidade de instanciar classes:

```typescript
describe('authGuard', () => {
  let authServiceSpy: { isAuthenticated: Mock };
  let routerSpy: { createUrlTree: Mock };

  beforeEach(() => {
    authServiceSpy = { isAuthenticated: vi.fn() };
    routerSpy = { createUrlTree: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: Router, useValue: routerSpy }
      ]
    });
  });

  it('deve permitir acesso quando usuario estiver autenticado', () => {
    authServiceSpy.isAuthenticated.mockReturnValue(true);

    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );

    expect(result).toBe(true);
  });

  it('deve redirecionar para /login quando usuario nao estiver autenticado', () => {
    const loginUrlTree = {} as UrlTree;
    authServiceSpy.isAuthenticated.mockReturnValue(false);
    routerSpy.createUrlTree.mockReturnValue(loginUrlTree);

    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );

    expect(result).toBe(loginUrlTree);
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login']);
  });
});
```

---

## Testando Functional HTTP Interceptors (`HttpInterceptorFn`)

Interceptors funcionais são testados configurando `provideHttpClient(withInterceptors([authInterceptor]))` junto a `provideHttpClientTesting()`:

```typescript
describe('authInterceptor', () => {
  let httpClient: HttpClient;
  let httpMock: HttpTestingController;
  let tokenStorage: { getToken: Mock };

  beforeEach(() => {
    tokenStorage = { getToken: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: TokenStorageService, useValue: tokenStorage },
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting()
      ]
    });

    httpClient = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('deve adicionar cabecalho Authorization Bearer quando houver token valido', () => {
    tokenStorage.getToken.mockReturnValue('mock-jwt-token');

    httpClient.get('/api/v1/profile').subscribe();

    const req = httpMock.expectOne('/api/v1/profile');
    expect(req.request.headers.get('Authorization')).toBe('Bearer mock-jwt-token');
    req.flush({});
  });

  it('nao deve adicionar cabecalho Authorization quando nao houver token', () => {
    tokenStorage.getToken.mockReturnValue(null);

    httpClient.get('/api/v1/public').subscribe();

    const req = httpMock.expectOne('/api/v1/public');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });
});
```

---

## Testes E2E com Playwright: Autenticação Otimizada via `storageState`

Em suítes End-to-End (E2E) com Playwright, repetir formulários de login a cada teste individual é um anti-padrão que multiplica o tempo de execução e introduz flakiness.

Adote o padrão **`storageState` com Setup Global de Autenticação**:

1. **Setup de Autenticação (`e2e/auth.setup.ts`):** Executa o fluxo de login uma única vez e persiste cookies, tokens e localStorage:
   ```typescript
   import { test as setup, expect } from '@playwright/test';

   const authFile = 'playwright/.auth/user.json';

   setup('autenticar usuario corporativo', async ({ page }) => {
     await page.goto('/login');
     // Credenciais de conta de teste injetadas pelo ambiente (ex.: `op run -- npx playwright test`); nunca literais no código
     await page.getByLabel('E-mail').fill(process.env.E2E_USER_EMAIL!);
     await page.getByLabel('Senha').fill(process.env.E2E_USER_PASSWORD!);
     await page.getByRole('button', { name: 'Entrar' }).click();
     await page.waitForURL('/dashboard');

     await page.context().storageState({ path: authFile });
   });
   ```
   O arquivo de estado contém cookies e tokens de sessão reutilizáveis: adicione `playwright/.auth` ao `.gitignore` e nunca o versione ([playwright.dev/docs/auth](https://playwright.dev/docs/auth), acesso em 2026-12-06).

2. **Reutilização Instantânea nos Testes (`playwright.config.ts`):** O projeto dependente reutiliza a sessão salva sem abrir a tela de login:
   ```typescript
   export default defineConfig({
     projects: [
       { name: 'setup', testMatch: /.*\.setup\.ts/ },
       {
         name: 'chromium',
         use: {
           ...devices['Desktop Chrome'],
           storageState: 'playwright/.auth/user.json',
         },
         dependencies: ['setup'],
       },
     ],
   });
   ```
   Acelera a esteira E2E ao reaproveitar a sessão autenticada em vez de repetir o login a cada teste, eliminando gargalos de rede e falhas transitórias de autenticação.

---

## Testes Automatizados de Acessibilidade com `axe-core`

Toda tela crítica deve ter uma auditoria WCAG 2.2 AA automatizada na suíte E2E, usando `@axe-core/playwright` (`npm i -D @axe-core/playwright`), conforme [playwright.dev/docs/accessibility-testing](https://playwright.dev/docs/accessibility-testing) (acesso em 2026-12-06). O template canônico é `templates/design/a11y.spec.ts` (instalado pela heurística `UI-05` de `guides/design-ui-ux/guia-universal-design-ui-ux-acessibilidade.md`):

```typescript
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const ROUTES = ['/'];

for (const route of ROUTES) {
  test(`a11y: ${route} sem violações WCAG 2.2 AA`, async ({ page }) => {
    await page.goto(route);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
}
```

A varredura automática cobre apenas parte dos critérios WCAG: complemente com navegação por teclado (`page.keyboard.press('Tab')` + `toBeFocused()`) e revisão manual.

---

## Componentes em Browser Real e Regressão Visual (Vitest Browser Mode)

Para testes que dependem de renderização real, instale um provider (`npm i -D @vitest/browser-playwright playwright`) e rode `ng test --browsers=chromiumHeadless` (https://angular.dev/guide/testing, acesso em 2026-12-07). Regressão visual usa `toMatchScreenshot`; gere e compare baselines **só em container/CI padronizado**, pois a renderização varia entre SOs (https://vitest.dev/guide/browser/visual-regression-testing, acesso em 2026-12-07):

```typescript
import { expect, test } from 'vitest';
import { page } from 'vitest/browser';

test('botão primário mantém o visual aprovado', async () => {
  // Arrange: renderize o componente (TestBed) antes da captura
  // Act + Assert
  await expect(page.getByRole('button')).toMatchScreenshot();
});
```

---

## Testes Gerados por IA (Playwright Test Agents)

Os agentes `planner`/`generator`/`healer` (`npx playwright init-agents --loop=claude`; regenere as definições a cada upgrade do Playwright — https://playwright.dev/docs/test-agents, acesso em 2026-12-07) produzem código que **passa por revisão humana em PR** como qualquer outro. O `healer` nunca pode afrouxar asserções, trocar locators semânticos (`getByRole`) por CSS/XPath, adicionar `waitForTimeout` nem marcar testes como `skip`/`fixme` para ficar verde.
