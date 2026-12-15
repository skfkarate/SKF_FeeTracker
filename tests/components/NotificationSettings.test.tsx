import { createElement, type ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NotificationSettings from "@/app/notification-settings/page";
const mocks = vi.hoisted(() => ({ config: vi.fn(), status: vi.fn(), save: vi.fn(), permission: vi.fn(), role: "admin" }));
vi.mock("@/lib/client-auth", () => ({ useFeeTrackAuth: () => ({ user: "tester", role: mocks.role, checking: false }) }));
vi.mock("@/components/ui/PageShell", () => ({ default: ({ children }: { children: ReactNode }) => createElement("main", null, children) }));
vi.mock("@/lib/api", () => ({ getPushConfig: mocks.config, deviceStatus: mocks.status, savePushSubscription: mocks.save, disableDevice: vi.fn(), testDevice: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks(); mocks.role = "admin";
  mocks.permission.mockResolvedValue("granted");
  vi.stubGlobal("Notification", { permission: "default", requestPermission: mocks.permission });
  vi.stubGlobal("PushManager", function PushManager() {});
  const sub = { endpoint: "https://web.push.apple.com/test", toJSON: () => ({ endpoint: "https://web.push.apple.com/test" }) };
  const registration = { pushManager: { getSubscription: async () => null, subscribe: async () => sub } };
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => registration, ready: Promise.resolve(registration) } });
});
describe("notification enrollment experience", () => {
  it("does not ask for browser permission before server setup is ready", async () => {
    mocks.config.mockResolvedValue({ publicKey: "", available: false, reason: "Device notifications are awaiting server setup." });
    render(<NotificationSettings />);
    await screen.findByText("Device notifications are awaiting server setup.");
    expect(screen.getByRole("button", { name: "Enable notifications" })).toHaveProperty("disabled", true);
    expect(mocks.permission).not.toHaveBeenCalled();
    expect(mocks.status).not.toHaveBeenCalled();
  });
  it("confirms a device registration and distinguishes rollout from enrollment", async () => {
    mocks.config.mockResolvedValue({ publicKey: btoa(String.fromCharCode(4, ...new Array(64).fill(1))), available: true, deliveryEnabled: false, reason: "Automatic alerts are awaiting rollout." });
    mocks.status.mockResolvedValue({ registered: true }); mocks.save.mockResolvedValue(undefined);
    render(<NotificationSettings />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Enable notifications" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Enable notifications" }));
    await screen.findByText("Registered on this device");
    expect(mocks.permission).toHaveBeenCalledTimes(1);
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText("Automatic alerts are awaiting rollout.").length).toBeGreaterThan(0);
  });
  it("does not offer device enrollment to read-only accounts", async () => {
    mocks.role = "fee_viewer";
    mocks.config.mockResolvedValue({ publicKey: "configured", available: true });
    render(<NotificationSettings />);
    await screen.findByText(/Device alerts are available to operator accounts/);
    expect(screen.getByRole("button", { name: "Enable notifications" })).toHaveProperty("disabled", true);
  });
});
