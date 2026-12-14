import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEETRACK_SESSION_EXPIRED_EVENT, storeFeeTrackSession, useFeeTrackAuth } from "@/lib/client-auth";
import { getStudents, invalidateCache } from "@/lib/api";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
const { replace } = router;
vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  replace.mockReset();
  localStorage.clear();
  invalidateCache();
});

describe("expired staff session recovery", () => {
  it("clears identity and sends an open workspace to sign-in when the backend rejects the session", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(Response.json({ authenticated: true, user: "Asha", role: "admin", branchScope: "all" }))
      .mockResolvedValueOnce(Response.json({ success: false, error: "FeeTrack staff session is required." }, { status: 401 })));
    const { result } = renderHook(() => useFeeTrackAuth());
    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(result.current.user).toBe("asha");
    await act(async () => {
      await expect(getStudents("MPSC", 11, true, 2026)).rejects.toThrow("staff session is required");
    });
    expect(localStorage.getItem("skf_user")).toBeNull();
    expect(result.current.user).toBeNull();
    expect(replace).toHaveBeenCalledWith("/?reason=session-expired");
  });

  it("does not let a late session check restore a rejected identity", async () => {
    let finish!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise<Response>(resolve => { finish = resolve; })));
    const { result } = renderHook(() => useFeeTrackAuth());
    act(() => window.dispatchEvent(new Event(FEETRACK_SESSION_EXPIRED_EVENT)));
    await act(async () => { finish(Response.json({ authenticated: true, user: "Asha", role: "admin" })); });
    expect(result.current.user).toBeNull();
    expect(replace).toHaveBeenCalledWith("/?reason=session-expired");
  });

  it("allows sign-in when local storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
    expect(() => storeFeeTrackSession("Asha")).not.toThrow();
  });
});
