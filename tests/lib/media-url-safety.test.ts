import { describe, expect, it } from "vitest";
import { normalizeKarateMediaUrl, practicePhotoUrl } from "@/lib/media-url";
describe("media destination safety", () => {
  it.each(["javascript:alert(1)", "data:text/html,test", "file:///etc/passwd", "https://user:password@example.test/photo", "\\\\evil.test\\image", "https://example.test/\nphoto"])("rejects an active or ambiguous URL %s", value => {
    expect(practicePhotoUrl(value)).toBe("");
    expect(normalizeKarateMediaUrl(value)).toBe("");
  });
  it("preserves HTTPS media and private same-origin previews", () => {
    expect(practicePhotoUrl("https://example.test/photo.jpg")).toBe("https://example.test/photo.jpg");
    expect(practicePhotoUrl("folder/image.jpg")).toBe("/api/feetrack/practice-photos/preview?path=folder%2Fimage.jpg");
  });
});
