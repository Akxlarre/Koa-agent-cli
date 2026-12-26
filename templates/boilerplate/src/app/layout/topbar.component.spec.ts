import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Bell, ChevronRight, Home, LogOut, LucideAngularModule, Menu } from 'lucide-angular';
import { MessageService } from 'primeng/api';
import { vi } from 'vitest';
import { AuthFacade } from '@core/services/auth.facade';
import { TopbarComponent } from './topbar.component';

describe('TopbarComponent', () => {
  it('desde el menú de usuario se puede cerrar la sesión', async () => {
    const auth = { currentUser: signal({ name: 'Ana Rojas', initials: 'AR' }), logout: vi.fn() };
    TestBed.configureTestingModule({
      imports: [
        TopbarComponent,
        LucideAngularModule.pick({ Bell, ChevronRight, Home, LogOut, Menu }),
      ],
      providers: [provideRouter([]), MessageService, { provide: AuthFacade, useValue: auth }],
    });
    const fixture = TestBed.createComponent(TopbarComponent);
    fixture.detectChanges();

    const avatar = '[data-llm-action="open-user-profile-menu"] button';
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(avatar)!.click();
    await fixture.whenStable();

    // PrimeNG lo dibuja en <body>, fuera del componente.
    const option = document.querySelector<HTMLElement>('.p-menu .p-menu-item-link')!;
    expect(option.textContent).toContain('Cerrar sesión');
    option.click();
    expect(auth.logout).toHaveBeenCalled();
  });
});
