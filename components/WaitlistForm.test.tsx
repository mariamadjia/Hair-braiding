import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import WaitlistForm from "@/app/academy/WaitlistForm";

const fill = () => {
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Ada " } });
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Test" } });
  fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "2105550100" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Join the waitlist" }));
};
const answer = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WaitlistForm", () => {
  it("sends the chosen class and confirms the spot", async () => {
    answer(200, { joined: true });
    render(<WaitlistForm classId="boho" onClassChange={() => {}} />);
    fill();

    expect((await screen.findByRole("status")).textContent).toContain("Ada");
    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/backend-api/api/class-waitlist");
    expect(JSON.parse(String(options?.body))).toMatchObject({ name: "Ada Test", classKey: "boho" });
  });

  it("shows what to fix and keeps the answers", async () => {
    answer(400, { error: "Enter a phone number with the area code." });
    render(<WaitlistForm classId="boho" onClassChange={() => {}} />);
    fill();

    expect((await screen.findByRole("alert")).textContent).toBe("Enter a phone number with the area code.");
    expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Test");
  });

  it("never says someone joined when saving failed", async () => {
    answer(500, { error: "Internal server error" });
    render(<WaitlistForm classId="boho" onClassChange={() => {}} />);
    fill();

    expect((await screen.findByRole("alert")).textContent).toContain("couldn't save your spot");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
