import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Hero from "./Hero";

vi.mock("next/font/google", () => ({ Italiana: () => ({ variable: "font" }), Tenor_Sans: () => ({ variable: "font" }) }));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const photo = (name: string) => ({ imageUrl: `https://photos.test/${name}.jpg`, focalPosition: "center" });
const answer = (body: unknown) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: () => Promise.resolve(body) }));
const props = { videoSrc: "", useVideo: false };
const settled = async () => {
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 20));
};

describe("Hero photos", () => {
  beforeEach(() => answer({ images: [photo("one")], source: "backend" }));
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("has the first photo in the page before any script runs", () => {
    const html = renderToString(<Hero {...props} initialImages={[photo("one")]} />);
    expect(html).toContain("https://photos.test/one.jpg");
    expect(html).not.toContain("Loading...");
  });

  it("shows a photo changed in admin since the page was made", async () => {
    answer({ images: [photo("new")], source: "backend" });
    const { container } = render(<Hero {...props} initialImages={[photo("one")]} />);
    await waitFor(() => expect(container.innerHTML).toContain("new.jpg"));
  });

  it("keeps the real photos when the backend is down", async () => {
    answer({ images: [photo("stand-in")], source: "filesystem" });
    const { container } = render(<Hero {...props} initialImages={[photo("one")]} />);
    await settled();
    expect(container.innerHTML).toContain("one.jpg");
    expect(container.innerHTML).not.toContain("stand-in.jpg");
  });

  it("still finds photos by itself when the page came without any", async () => {
    render(<Hero {...props} />);
    expect(screen.getByText("Loading...")).toBeTruthy();
    await waitFor(() => expect(screen.getByAltText("AH Braiding portfolio style 1")).toBeTruthy());
  });
});
