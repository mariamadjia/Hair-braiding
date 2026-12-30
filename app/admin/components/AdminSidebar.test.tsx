import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AdminSidebar } from "./AdminSidebar";

afterEach(cleanup);

const group = (name: string) => screen.getByRole("button", { name });
const sidebar = (section: string, go = vi.fn()) => <AdminSidebar currentSection={section} onSectionChange={go} onLogout={vi.fn()} />;

describe("admin sidebar", () => {
  it("writes out Sign out", () => {
    const signOut = vi.fn();
    render(<AdminSidebar currentSection="dashboard" onSectionChange={vi.fn()} onLogout={signOut} />);
    fireEvent.click(screen.getByText("Sign out"));
    expect(signOut).toHaveBeenCalled();
  });

  it("folds the groups until they are opened", () => {
    const go = vi.fn();
    render(sidebar("dashboard", go));
    expect(group("Settings")).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(group("Settings"));
    expect(group("Settings")).toHaveAttribute("aria-expanded", "true");
    expect(go).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Employees" }));
    expect(go).toHaveBeenCalledWith("staff");
  });

  it("opens the group of the current page, which can still be folded", () => {
    const { rerender } = render(sidebar("dashboard"));
    rerender(sidebar("pricing"));
    expect(group("Services and website")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Pricing" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(group("Services and website"));
    expect(group("Services and website")).toHaveAttribute("aria-expanded", "false");
  });
});
