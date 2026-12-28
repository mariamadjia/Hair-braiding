// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const sendMail = vi.hoisted(() => vi.fn());
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));

import { POST } from "./route";

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];

function apply(photo?: File) {
  const form = new FormData();
  Object.entries({
    firstName: "Test", lastName: "Person", email: "test@example.com", phone: "2105550100",
    yearsOfExperience: "3", specialties: "Knotless", availability: "Full-time",
  }).forEach(([key, value]) => form.append(key, value));
  if (photo) form.append("photos", photo);
  return POST(new Request("http://localhost/api/join-us", { method: "POST", body: form }) as NextRequest);
}

describe("job application photos", () => {
  beforeEach(() => {
    sendMail.mockReset();
    vi.stubEnv("SMTP_HOST", "localhost");
    vi.stubEnv("SMTP_PORT", "25");
    vi.stubEnv("SMTP_USER", "test@example.com");
    vi.stubEnv("SMTP_PASS", "test");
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
  });

  it("still sends an application without photos", async () => {
    expect((await apply()).status).toBe(200);
    expect(sendMail).toHaveBeenCalledOnce();
  });
});
