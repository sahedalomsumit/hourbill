import { describe, expect, it } from "vitest";
import { toRowData } from "@/lib/appwrite/rows";

describe("Appwrite row serialization", () => {
  it("serializes nullable string fields as empty strings so they can be cleared", () => {
    expect(
      toRowData({
        avatar_url: null,
        logo_url: null,
        credit_note_for: null,
        pdf_path: null,
        provider_id: null,
        error: null,
      }),
    ).toEqual({
      avatar_url: "",
      logo_url: "",
      credit_note_for: "",
      pdf_path: "",
      provider_id: "",
      error: "",
    });
  });

  it("omits null optional values and local metadata", () => {
    expect(
      toRowData({
        id: "local-id",
        deleted_at: null,
        delivered_at: null,
        _pending: true,
        $createdAt: "remote-meta",
        name: "Client",
      }),
    ).toEqual({ name: "Client" });
  });
});
