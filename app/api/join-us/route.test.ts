// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const sendMail = vi.hoisted(() => vi.fn());
const save = vi.fn();
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));

import { applicationEmail } from "@/lib/application-email";
import { POST } from "./route";

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];

function apply(photo?: File) {
  const form = new FormData();
  Object.entries({
    firstName: "Test", lastName: "Person", email: "test@example.com", phone: "2105550100",
    yearsOfExperience: "3", specialties: "Knotless", availability: "Full-time",
  }).forEach(([key, value]) => form.append(key, value));
  if (photo) form.append("photos", photo);
  return POST(new Request("http://localhost/api/join-us", { method: "POST", body: form, headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" } }) as NextRequest);
}

describe("job applications", () => {
  beforeEach(() => {
    sendMail.mockReset();
    save.mockReset().mockImplementation(async () => new Response("{}"));
    vi.stubGlobal("fetch", save);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SMTP_HOST", "localhost");
    vi.stubEnv("SMTP_PORT", "25");
    vi.stubEnv("SMTP_USER", "test@example.com");
    vi.stubEnv("SMTP_PASS", "test");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("saves the application and its photos for the admin Inbox", async () => {
    expect((await apply(new File([new Uint8Array(JPEG)], "work.jpg", { type: "image/jpeg" }))).status).toBe(200);
    const [url, init] = save.mock.calls[0];
    expect(url).toMatch(/\/api\/braider-applications$/);
    expect(init.headers).toEqual({ "X-Forwarded-For": "203.0.113.7" });
    expect(Object.fromEntries(init.body)).toMatchObject({ firstName: "Test", lastName: "Person", email: "test@example.com", phone: "2105550100", yearsOfExperience: "3", specialties: "Knotless", availability: "Full-time" });
    const photo = init.body.get("photos") as File;
    expect(photo.type).toBe("image/jpeg");
    expect([...new Uint8Array(await photo.arrayBuffer())]).toEqual(JPEG);
  });

  it("accepts the application when only the email or only the Inbox works", async () => {
    save.mockResolvedValueOnce(new Response("", { status: 503 }));
    expect((await apply()).status).toBe(200);
    expect(sendMail).toHaveBeenCalledOnce();
    sendMail.mockRejectedValueOnce(new Error("mail is down"));
    expect((await apply()).status).toBe(200);
  });

  it("asks the braider to try again when neither works", async () => {
    save.mockRejectedValueOnce(new Error("backend is down"));
    sendMail.mockRejectedValueOnce(new Error("mail is down"));
    expect((await apply()).status).toBe(500);
  });

  it("sends a real photo with an ending that matches what it is", async () => {
    const response = await apply(new File([new Uint8Array(JPEG)], "my work.html", { type: "image/png" }));
    expect(response.status).toBe(200);
    expect(sendMail.mock.calls[0][0].attachments[0]).toMatchObject({ filename: "portfolio-1-my_work.jpg", contentType: "image/jpeg" });
  });

  it("refuses a web page pretending to be a photo", async () => {
    const response = await apply(new File(["<script>alert(1)</script>"], "photo.jpg", { type: "image/jpeg" }));
    expect(response.status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it("still sends an application without photos", async () => {
    expect((await apply()).status).toBe(200);
    expect(sendMail).toHaveBeenCalledOnce();
  });

  it("sends a short email with the braider's details", async () => {
    await apply();
    const mail = sendMail.mock.calls[0][0];
    expect(mail.subject).toBe("New braider: Test Person, 3, full-time");
    expect(mail.text).toBe("Test Person\nwants to braid at your salon.\n\nExperience: 3\nAvailable: Full-time\nSpecialties: Knotless\n\nPhone: 2105550100\nEmail: test@example.com\n\nNo work photos were sent. Reply to this email to answer Test.");
    expect(mail.html).toContain('href="tel:2105550100"');
    expect(mail.html).not.toContain("Portfolio");
  });

  it("shows what the braider typed as plain text and only links web addresses", () => {
    const application = { firstName: "<b>Ada</b>", lastName: "Test", email: "ada@example.com", phone: "2105550100", yearsOfExperience: "3–5 years", specialties: "Locs & twists", availability: "Weekends" };
    const unsafe = applicationEmail({ ...application, portfolio: "javascript:alert(1)" }, 2);
    expect(unsafe.html).not.toContain("<b>");
    expect(unsafe.html).toContain("Locs &amp; twists");
    expect(unsafe.html).not.toContain('href="javascript');
    expect(unsafe.text).toContain("2 work photos attached.");
    expect(applicationEmail({ ...application, portfolio: "https://example.com/ada" }, 1).html).toContain('href="https://example.com/ada"');
  });
});
