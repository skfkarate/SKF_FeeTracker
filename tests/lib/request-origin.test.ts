import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "../../middleware";

const endpoint = "https://fees.example.test/api/feetrack/data";

describe("FeeTrack mutation origin policy", () => {
  it.each(["https://other.example.test", "null"])("blocks POST from %s", (origin) => {
    const response = middleware(new NextRequest(endpoint, { method: "POST", headers: { origin } }));
    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("preserves requests from the FeeTrack origin and clients that omit Origin", () => {
    const sameOrigin = new NextRequest(endpoint, { method: "POST", headers: { origin: "https://fees.example.test" } });
    expect(middleware(sameOrigin).status).toBe(200);
    expect(middleware(new NextRequest(endpoint, { method: "POST" })).status).toBe(200);
  });

  it("uses the public request host when Next runs on an internal listener", () => {
    const request = new NextRequest("https://localhost:3000/api/feetrack/auth/login", {
      method: "POST",
      headers: { host: "fees.example.test", origin: "https://fees.example.test" },
    });
    expect(middleware(request).status).toBe(200);
  });

  it("does not treat a forwarded host as the public origin", () => {
    const request = new NextRequest(endpoint, {
      method: "POST",
      headers: {
        host: "fees.example.test",
        "x-forwarded-host": "other.example.test",
        origin: "https://other.example.test",
      },
    });
    expect(middleware(request).status).toBe(403);
  });
});
