import { describe, expect, it } from "vitest";
import { clearDashboardMemory, dashboardMemory, keepEarlyDashboard, rememberDashboard, takeEarlyDashboard } from "./dashboard-memory";

const answer = { appointments: [{ id: 1 }], recentRequests: [], at: new Date() };

describe("dashboard memory", () => {
  it("forgets everything on sign-out", () => {
    rememberDashboard(answer);
    keepEarlyDashboard(Promise.resolve(answer));
    clearDashboardMemory();
    expect(dashboardMemory()).toBeNull();
    expect(takeEarlyDashboard()).toBeNull();
  });

  it("uses an early request only once", async () => {
    keepEarlyDashboard(Promise.resolve(answer));
    expect(await takeEarlyDashboard()).toBe(answer);
    expect(takeEarlyDashboard()).toBeNull();
  });
});
