import { describe, expect, it } from "vitest";

import {
  canAccess,
  DESTINATION_TILES,
  isActiveTile,
  MOBILE_TILES,
  MORE_GROUPS,
  MORE_TILES,
  PRIMARY_TILES,
  SIDEBAR_GROUPS,
} from "@/lib/navigation";

describe("five-destination navigation model", () => {
  it("exposes the five canonical workspaces as primary destinations", () => {
    expect(PRIMARY_TILES.map((tile) => tile.label)).toEqual([
      "Home",
      "Students",
      "Finance",
      "Events",
      "Academy",
    ]);
  });

  it("keeps the mobile bar to five primary workspaces", () => {
    expect(MOBILE_TILES.map((tile) => tile.label)).toEqual([
      "Home",
      "Students",
      "Finance",
      "Events",
      "Academy",
    ]);
  });

  it("does not repeat event entity routes in the sidebar groups", () => {
    const keys = SIDEBAR_GROUPS.flatMap((group) => group.tiles.map((tile) => tile.key));
    expect(keys).not.toContain("tournaments");
    expect(keys).not.toContain("examinations");
    expect(keys).not.toContain("student-workspace");
    expect(keys).not.toContain("insights");
  });

  it("keeps advanced workspaces reachable from the mobile More sheet", () => {
    const keys = MORE_TILES.map((tile) => tile.key);
    expect(keys).toContain("performance");
    expect(keys).toContain("management");
    const groupedKeys = MORE_GROUPS.flatMap((group) => group.tiles.map((tile) => tile.key));
    expect(groupedKeys).toContain("performance");
    expect(groupedKeys).toContain("management");
  });

  it("keeps every destination backed by a working route", () => {
    for (const tile of DESTINATION_TILES) {
      expect(tile.href.startsWith("/")).toBe(true);
      expect(tile.description.length).toBeGreaterThan(8);
    }
  });

  it("does not expose a standalone black belt programme route", () => {
    expect(DESTINATION_TILES.some((tile) => tile.key === "blackbelt" || tile.href === "/blackbelt")).toBe(false);
    const events = DESTINATION_TILES.find((tile) => tile.key === "events")!;
    expect(events.match ?? []).not.toContain("/blackbelt");
  });
});

describe("navigation activation", () => {
  const events = DESTINATION_TILES.find((tile) => tile.key === "events")!;
  const students = DESTINATION_TILES.find((tile) => tile.key === "students")!;
  const finance = DESTINATION_TILES.find((tile) => tile.key === "finance")!;

  it("keeps Events active across tournaments and examinations", () => {
    expect(isActiveTile("/events", events)).toBe(true);
    expect(isActiveTile("/tournaments/ace0dfcd-c1c5-4c79-9857-a109ba4b3093", events)).toBe(true);
    expect(isActiveTile("/examinations/evt_1", events)).toBe(true);
  });

  it("keeps Students active inside a student workspace", () => {
    expect(isActiveTile("/students/MPSC", students)).toBe(true);
    expect(isActiveTile("/student-workspace/SKFRC02A1", students)).toBe(true);
  });

  it("keeps Finance active on collections but not on unrelated routes", () => {
    expect(isActiveTile("/finances", finance)).toBe(true);
    expect(isActiveTile("/pending-fees", finance)).toBe(true);
    expect(isActiveTile("/events", finance)).toBe(false);
  });
});

describe("navigation access", () => {
  it("limits management tools to admins", () => {
    expect(canAccess("manager", "admin")).toBe(true);
    expect(canAccess("manager", "instructor")).toBe(false);
    expect(canAccess("manager", null)).toBe(false);
  });

  it("allows operators to run events and admissions", () => {
    expect(canAccess("operator", "admin")).toBe(true);
    expect(canAccess("operator", "instructor")).toBe(true);
    expect(canAccess("operator", "fee_manager")).toBe(true);
    expect(canAccess("operator", "read_only")).toBe(false);
  });

  it("matches certificate authority to admins and instructors", () => {
    expect(canAccess("certificate", "admin")).toBe(true);
    expect(canAccess("certificate", "instructor")).toBe(true);
    expect(canAccess("certificate", "fee_manager")).toBe(false);
    expect(canAccess("certificate", "fee_viewer")).toBe(false);
    expect(canAccess("certificate", null)).toBe(false);
  });

  it("leaves unrestricted destinations available to every role", () => {
    expect(canAccess("everyone", null)).toBe(true);
    expect(canAccess(undefined, "read_only")).toBe(true);
  });
});
