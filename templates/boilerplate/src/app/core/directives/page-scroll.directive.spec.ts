import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router, RouterOutlet, provideRouter } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { PageScrollDirective } from './page-scroll.directive';

@Component({ template: '' })
class ScreenComponent {}

@Component({
  imports: [RouterOutlet, PageScrollDirective],
  template: '<div appPageScroll><router-outlet /></div>',
})
class ShellComponent {}

describe('PageScrollDirective', () => {
  async function shell() {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', component: ScreenComponent }])],
    });
    const router = TestBed.inject(Router);
    router.setUpLocationChangeListener(); // en la app lo hace el arranque: sin esto, «Atrás» no navega
    const fixture = TestBed.createComponent(ShellComponent);
    const area: HTMLElement = fixture.nativeElement.querySelector('[appPageScroll]');
    const settle = async (move: () => unknown) => {
      await move();
      await fixture.whenStable();
    };
    return {
      area,
      go: (url: string) => settle(() => router.navigateByUrl(url)),
      back: () =>
        settle(() => {
          const arrived = firstValueFrom(router.events.pipe(filter((e) => e instanceof NavigationEnd)));
          TestBed.inject(Location).back();
          return arrived;
        }),
    };
  }

  it('la pantalla nueva empieza arriba, no a la altura de la anterior', async () => {
    const { area, go } = await shell();
    await go('/productos');
    area.scrollTop = 700;

    await go('/productos/42');

    expect(area.scrollTop).toBe(0);
  });

  it('«Atrás» vuelve a donde estaba la lista', async () => {
    const { area, go, back } = await shell();
    await go('/productos');
    area.scrollTop = 700;
    await go('/productos/42');
    area.scrollTop = 90;

    await back();

    expect(area.scrollTop).toBe(700);
  });

  it('cambiar un filtro de la URL no mueve la pantalla', async () => {
    const { area, go } = await shell();
    await go('/productos?estado=activo');
    area.scrollTop = 700;

    await go('/productos?estado=archivado');

    expect(area.scrollTop).toBe(700);
  });
});
