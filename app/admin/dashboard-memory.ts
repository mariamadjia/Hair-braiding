/**
 * The last dashboard answer, kept only while this browser tab is open, so coming back to the
 * dashboard shows it at once while newer numbers load. Cleared on sign-out.
 */
export type DashboardData<T = unknown> = { appointments: T[]; recentRequests: T[]; at: Date };

let snapshot: DashboardData | null = null;
let early: Promise<DashboardData> | null = null;

export const dashboardMemory = () => snapshot;
export const rememberDashboard = (next: DashboardData) => { snapshot = next; };
export const clearDashboardMemory = () => { snapshot = null; early = null; };

/** A request started before the dashboard was on screen. It is used once. */
export const keepEarlyDashboard = (request: Promise<DashboardData>) => {
  early = request;
  request.catch(() => undefined);
};
export const takeEarlyDashboard = <T,>() => {
  const request = early as Promise<DashboardData<T>> | null;
  early = null;
  return request;
};
