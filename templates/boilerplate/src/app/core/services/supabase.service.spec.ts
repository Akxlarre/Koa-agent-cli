import { TestBed } from "@angular/core/testing";
import { vi } from "vitest";
import { SupabaseService } from "./supabase.service";

describe("SupabaseService", () => {
  let service: SupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SupabaseService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("db getter should return a SupabaseClient instance", () => {
    expect(service.db).toBeTruthy();
  });

  it("db should expose the from() query builder", () => {
    expect(typeof service.db.from).toBe("function");
  });

  it("onAuthStateChange() should be a function", () => {
    expect(typeof service.onAuthStateChange).toBe("function");
  });

  it("getUser() should return a Promise", () => {
    const result = service.getUser();
    expect(result).toBeInstanceOf(Promise);
    // Suppress unhandled rejection from placeholder Supabase URL in tests
    result.catch(() => {});
  });

  it("getSession() should return a Promise", () => {
    const result = service.getSession();
    expect(result).toBeInstanceOf(Promise);
    result.catch(() => {});
  });

  it("signIn() should be a function", () => {
    expect(typeof service.signIn).toBe("function");
  });

  it("signOut() closes only this device's session", async () => {
    const signOut = vi
      .spyOn(service.db.auth, "signOut")
      .mockResolvedValue({ error: null });
    await service.signOut();
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("signUp() should be a function", () => {
    expect(typeof service.signUp).toBe("function");
  });

  it("resetPasswordForEmail() says which screen the link opens", async () => {
    const reset = vi
      .spyOn(service.db.auth, "resetPasswordForEmail")
      .mockResolvedValue({ data: {}, error: null });
    await service.resetPasswordForEmail("ana@ejemplo.com", "https://app.test/x");
    expect(reset).toHaveBeenCalledWith("ana@ejemplo.com", {
      redirectTo: "https://app.test/x",
    });
  });

  it("refreshSession() should return a Promise", () => {
    const result = service.refreshSession();
    expect(result).toBeInstanceOf(Promise);
    result.catch(() => {});
  });
});
