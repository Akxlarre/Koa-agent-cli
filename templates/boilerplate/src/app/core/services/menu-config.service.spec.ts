import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { UserRole } from "@core/models/user.model";
import { AuthFacade } from "./auth.facade";
import { MenuConfigService } from "./menu-config.service";

describe("MenuConfigService", () => {
  let service: MenuConfigService;
  const currentUser = signal<{ role: UserRole } | null>(null);

  beforeEach(() => {
    currentUser.set({ role: "admin" });
    TestBed.configureTestingModule({
      providers: [{ provide: AuthFacade, useValue: { currentUser } }],
    });
    service = TestBed.inject(MenuConfigService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("menuItems() should return a non-empty array", () => {
    expect(service.menuItems().length).toBeGreaterThan(0);
  });

  it("every item should have label, icon, and routerLink", () => {
    service.menuItems().forEach((item) => {
      expect(item.label).toBeTruthy();
      expect(item.icon).toBeTruthy();
      expect(item.routerLink).toBeTruthy();
    });
  });

  it("no icon should use 'pi pi-' prefix — must be Lucide names", () => {
    service.menuItems().forEach((item) => {
      expect(item.icon.startsWith("pi ")).toBe(false);
    });
  });

  it("the first item should be the home screen, /app/dashboard", () => {
    const first = service.menuItems()[0];
    expect(first.routerLink).toBe("/app/dashboard");
    expect(first.icon).toBe("layout-dashboard");
  });

  it("the history is offered only to an admin: the route would send anyone else back", () => {
    const offersHistory = () =>
      service.menuItems().some((item) => item.routerLink === "/app/historial");
    expect(offersHistory()).toBe(true);
    currentUser.set({ role: "member" });
    expect(offersHistory()).toBe(false);
    currentUser.set(null);
    expect(offersHistory()).toBe(false);
  });

  it("every routerLink should start with '/'", () => {
    service.menuItems().forEach((item) => {
      expect(item.routerLink.startsWith("/")).toBe(true);
    });
  });
});
