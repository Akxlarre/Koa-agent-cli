import { Component, SecurityContext, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';
import { SafePipe } from './safe.pipe';

@Component({
  imports: [SafePipe],
  template: `<iframe title="Documento" [src]="url() | safe: 'resourceUrl'"></iframe>`,
})
class ViewerComponent {
  readonly url = input<string | null>(null);
}

describe('SafePipe', () => {
  const storage = `${environment.supabase.url}/storage/v1/object/sign/docs/contrato.pdf?token=abc`;

  function address(value: string | null): string | null {
    const trusted = TestBed.runInInjectionContext(() => new SafePipe()).transform(value);
    return TestBed.inject(DomSanitizer).sanitize(SecurityContext.RESOURCE_URL, trusted);
  }

  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it('muestra un documento de Storage', () => {
    const fixture = TestBed.createComponent(ViewerComponent);
    fixture.componentRef.setInput('url', storage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('iframe').src).toBe(storage);
  });

  it('deja pasar un archivo de la app y uno recién generado', () => {
    expect(address('/manual.pdf')).toBe(`${location.origin}/manual.pdf`);
    const blob = `blob:${location.origin}/0f8c`;
    expect(address(blob)).toBe(blob);
  });

  it.each([
    ['código', 'javascript:alert(document.domain)'],
    ['código con mayúsculas y espacios', ' JavaScript:alert(1)'],
    ['un documento armado en la dirección', 'data:text/html,<script>alert(1)</script>'],
    ['otro sitio', 'https://ejemplo.com/contrato.pdf'],
    ['un sitio que se parece', `${environment.supabase.url}.ejemplo.com/x.pdf`],
    ['un blob de otro sitio', 'blob:https://ejemplo.com/0f8c'],
  ])('deja en blanco %s', (_, value) => {
    expect(address(value)).toBe('about:blank');
    expect(console.warn).toHaveBeenCalledOnce();
  });

  it('sin documento queda en blanco, sin avisar', () => {
    expect(address(null)).toBe('about:blank');
    expect(console.warn).not.toHaveBeenCalled();
  });
});
