import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import WhatsAppPreview from "@/components/ui/WhatsAppPreview";

describe("Manual message previews", () => {
  it("shows emphasis without changing the original message", () => {
    const message = "Dear *Anjali*, _Aarav_'s fee is *₹735*.";
    expect(renderToStaticMarkup(<WhatsAppPreview message={message} />)).toBe("Dear <strong>Anjali</strong>, <em>Aarav</em>&#x27;s fee is <strong>₹735</strong>.");
    expect(message).toContain("*₹735*");
  });
  it("preserves unmatched formatting markers", () => {
    expect(renderToStaticMarkup(<WhatsAppPreview message="*Unclosed heading" />)).toBe("*Unclosed heading");
  });
  it("escapes untrusted template markup", () => {
    expect(renderToStaticMarkup(<WhatsAppPreview message={'*<script>alert(1)</script>*'} />)).toBe("<strong>&lt;script&gt;alert(1)&lt;/script&gt;</strong>");
  });
});
