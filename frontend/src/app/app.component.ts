import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppShellComponent } from './core/layout';

@Component({
  selector: 'lmd-root',
  standalone: true,
  imports: [RouterOutlet, AppShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lmd-app-shell>
      <router-outlet />
    </lmd-app-shell>
  `,
})
export class AppComponent {}
