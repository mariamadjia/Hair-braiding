import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminMessages } from "@/components/admin/AdminUI";
import { CreateSubcategoryModal } from "./CreateSubcategoryModal";
import { EditSubcategoryModal } from "./EditSubcategoryModal";
import { FlippingImagesModal } from "./FlippingImagesModal";

vi.mock("../utils/imageCompression", () => ({ compressImages: async (files: File[]) => files }));

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const photo = (id: number) => ({ id, imageUrl: `/p${id}.jpg`, title: `p${id}` }) as never;
const file = (name = "new.jpg", type = "image/jpeg") => new File(["x"], name, { type });

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("rotating photos window", () => {
  const open = (images: string[], library: string[] = []) => {
    const onSave = vi.fn(), onClose = vi.fn();
    render(<><AdminMessages /><FlippingImagesModal category={{ id: 1, name: "Twists", images }} allCategoryImages={[]} fallbackImageUrls={library} onSave={onSave} onClose={onClose} /></>);
    return { onSave, onClose };
  };

  it("keeps at least 2 photos", () => {
    open(["/a.jpg", "/b.jpg"]);
    expect(button("Take photo 1 out of rotation").disabled).toBe(true);
  });

  it("offers no more photos once there are 5", () => {
    open(["/a.jpg", "/b.jpg", "/c.jpg", "/d.jpg", "/e.jpg"], ["/f.jpg"]);
    expect(screen.queryByRole("button", { name: /Add category photo/ })).toBeNull();
    fireEvent.click(button("Take photo 5 out of rotation"));
    // The spare one, and the one just taken out.
    expect(screen.getAllByRole("button", { name: /Add category photo/ })).toHaveLength(2);
  });

  it("saves the chosen photos in order", async () => {
    const { onSave } = open(["/a.jpg", "/b.jpg"], ["/c.jpg"]);
    fireEvent.click(button("Add category photo 1"));
    fireEvent.click(button("Save changes"));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(["/a.jpg", "/b.jpg", "/c.jpg"]));
  });

  it("stays open and says so when saving fails", async () => {
    const { onSave, onClose } = open(["/a.jpg", "/b.jpg"]);
    onSave.mockRejectedValue(new Error("no"));
    fireEvent.click(button("Save changes"));
    await screen.findByText("The rotating photos could not be saved. Try again.");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("asks before closing only when something changed", async () => {
    const { onClose } = open(["/a.jpg", "/b.jpg", "/c.jpg"]);
    fireEvent.click(button("Take photo 1 out of rotation"));
    fireEvent.click(button("Cancel"));
    fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(button("Cancel"));
    fireEvent.click(await screen.findByRole("button", { name: "Close without saving" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});

describe("style window", () => {
  let calls: string[];
  const open = async (photos: never[], uploadOk = true) => {
    calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(String(url));
      const upload = String(url).endsWith("/upload");
      return { ok: !upload || uploadOk, json: async () => upload ? photo(9) : photos };
    }));
    const onSave = vi.fn(async () => undefined), onClose = vi.fn(), onUploaded = vi.fn();
    render(<><AdminMessages /><EditSubcategoryModal subcategory={{ id: 4, name: "Knotless", images: photos }} categoryId={1} onSave={onSave} onClose={onClose} onUploaded={onUploaded} /></>);
    await screen.findByText(`Photos (${photos.length})`);
    return { onSave, onClose, onUploaded };
  };
  const drop = (files: File[]) => fireEvent.drop(screen.getByText("Drop photos here, or tap to choose"), { dataTransfer: { files, types: ["Files"] } });

  it("deletes a photo only when saved", async () => {
    const { onSave } = await open([photo(1), photo(2)]);
    fireEvent.click(button("Delete photo 1"));
    fireEvent.click(await screen.findByRole("button", { name: "Delete photo" }));
    await screen.findByText("Not saved yet. 1 photo will be deleted when you save.");
    expect(calls).toHaveLength(1);
    expect(button("Delete photo 1").disabled).toBe(true);
    fireEvent.click(button("Save changes"));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith("Knotless", [2], [1]));
  });

  it("uploads dropped photos right away", async () => {
    const { onUploaded } = await open([photo(1)]);
    drop([file()]);
    await screen.findByText("Photos (2)");
    expect(onUploaded).toHaveBeenCalledOnce();
    expect(screen.getByText("No unsaved changes")).toBeTruthy();
  });

  it("refuses files that are not photos", async () => {
    await open([photo(1)]);
    drop([file("notes.pdf", "application/pdf")]);
    await screen.findByText(/notes.pdf: Use a JPG/);
    expect(calls).toHaveLength(1);
  });

  it("says so when an upload fails", async () => {
    const { onUploaded } = await open([photo(1)], false);
    drop([file()]);
    await screen.findByText("new.jpg could not be uploaded. Try again.");
    expect(onUploaded).not.toHaveBeenCalled();
  });

  it("keeps the changes when saving fails", async () => {
    const { onSave } = await open([photo(1)]);
    onSave.mockRejectedValue(new Error("The name could not be saved. Try again."));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "New name" } });
    fireEvent.click(button("Save changes"));
    await screen.findByText("The name could not be saved. Try again.");
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("New name");
  });

  it("needs a name and a photo", async () => {
    await open([]);
    expect(screen.getByText("Add at least 1 photo")).toBeTruthy();
    expect(button("Save changes").disabled).toBe(true);
  });
});

describe("add a style window", () => {
  it("sends the trimmed name, and keeps it when adding fails", async () => {
    const onCreate = vi.fn().mockRejectedValue(new Error("no"));
    render(<CreateSubcategoryModal onClose={vi.fn()} onCreate={onCreate} />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(button("Add style").disabled).toBe(true);
    fireEvent.change(input, { target: { value: "  Bora Bora " } });
    fireEvent.click(button("Add style"));
    await screen.findByText("The style could not be added. Try again.");
    expect(onCreate).toHaveBeenCalledWith("Bora Bora");
    expect(input.value).toBe("  Bora Bora ");
  });
});
