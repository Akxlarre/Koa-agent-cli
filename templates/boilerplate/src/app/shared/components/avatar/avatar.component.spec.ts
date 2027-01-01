import { TestBed } from '@angular/core/testing';
import { AvatarComponent } from './avatar.component';

describe('AvatarComponent', () => {
  it('sin foto muestra las iniciales; con foto, la foto', () => {
    const fixture = TestBed.createComponent(AvatarComponent);
    const host: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('initials', 'AR');
    fixture.detectChanges();
    expect(host.textContent?.trim()).toBe('AR');

    fixture.componentRef.setInput('image', '/ana.png');
    fixture.detectChanges();
    expect(host.textContent?.trim()).toBe('');
    expect(host.querySelector('img')!.getAttribute('src')).toBe('/ana.png');
  });
});
