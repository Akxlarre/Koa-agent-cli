import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertTriangle, Bell, Info, LucideAngularModule } from 'lucide-angular';
import type { Notification } from '@core/models/notification.model';
import { NotificationsPanelComponent } from './notifications-panel.component';

const NOTIFICATIONS: Notification[] = [
  { id: 'a', title: 'Pago recibido', message: 'Factura 12', read: false, createdAt: new Date() },
  {
    id: 'b',
    title: 'Poco espacio',
    message: 'Queda el 5 %',
    type: 'warning',
    read: true,
    createdAt: new Date(),
  },
];

describe('NotificationsPanelComponent', () => {
  let fixture: ComponentFixture<NotificationsPanelComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        NotificationsPanelComponent,
        LucideAngularModule.pick({ AlertTriangle, Bell, Info }),
      ],
    });
    fixture = TestBed.createComponent(NotificationsPanelComponent);
    host = fixture.nativeElement;
    document.body.append(host);
  });

  afterEach(() => host.remove());

  function render(notifications: Notification[]): void {
    fixture.componentRef.setInput('notifications', notifications);
    fixture.componentRef.setInput('unreadCount', notifications.filter((n) => !n.read).length);
    fixture.detectChanges();
  }

  it('solo las que no se leyeron se pueden tocar, y avisan cuál', () => {
    const read: string[] = [];
    fixture.componentInstance.read.subscribe((id) => read.push(id));
    render(NOTIFICATIONS);

    const items = host.querySelectorAll<HTMLButtonElement>('li button');
    expect(items.length).toBe(1);
    expect(items[0].textContent).toContain('Pago recibido');
    items[0].click();
    expect(read).toEqual(['a']);
  });

  it('al marcarlas, el foco queda en el panel: el botón que lo tenía deja de existir', () => {
    render(NOTIFICATIONS);
    const all = host.querySelector<HTMLButtonElement>(
      '[data-llm-action="mark-all-notifications-read"]',
    )!;
    all.focus();
    all.click();
    render(NOTIFICATIONS.map((n) => ({ ...n, read: true })));

    expect(host.querySelector('button')).toBeNull();
    expect(host.contains(document.activeElement)).toBe(true);
  });

  it('sin notificaciones, lo dice', () => {
    render([]);
    expect(host.textContent).toContain('No tienes notificaciones');
  });
});
