import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertCanViewRequest,
  getNextStatus,
  type RequestStatus,
  type TransitionAction,
  transitionRequest,
  type UserRole,
  WorkflowError,
  type WorkflowRequest,
} from "@/lib/request-workflow";
import {
  createRequestSchema,
  roleSchema,
  transitionSchema,
} from "@/lib/schemas";

function makeRequest(status: RequestStatus, createdBy = "creator-1"): WorkflowRequest {
  return {
    id: "req-1",
    title: "Procurement request",
    description: "Purchase monitor",
    status,
    createdBy,
    createdAt: "2026-12-17T00:00:00.000Z",
    updatedAt: "2026-12-17T00:00:00.000Z",
  };
}

describe("Zod validation schemas", () => {
  it("validates and trims title and description", () => {
    const parsed = createRequestSchema.parse({
      title: "  Laptop order  ",
      description: "  Need a development laptop  ",
    });

    assert.deepEqual(parsed, {
      title: "Laptop order",
      description: "Need a development laptop",
    });
  });

  it("rejects empty or whitespace-only fields and over-length values", () => {
    assert.equal(
      createRequestSchema.safeParse({ title: "   ", description: "Valid" }).success,
      false,
    );
    assert.equal(
      createRequestSchema.safeParse({ title: "Valid", description: "" }).success,
      false,
    );
    assert.equal(
      createRequestSchema.safeParse({
        title: "a".repeat(121),
        description: "Valid",
      }).success,
      false,
    );
    assert.equal(
      createRequestSchema.safeParse({
        title: "Valid",
        description: "a".repeat(1001),
      }).success,
      false,
    );
  });

  it("validates roles and transition actions", () => {
    assert.equal(roleSchema.safeParse("Creator").success, true);
    assert.equal(roleSchema.safeParse("Reviewer").success, true);
    assert.equal(roleSchema.safeParse("Admin").success, false);

    assert.equal(transitionSchema.safeParse({ action: "submit" }).success, true);
    assert.equal(transitionSchema.safeParse({ action: "delete" }).success, false);
  });
});

describe("getNextStatus centralized workflow", () => {
  const validCases: Array<[RequestStatus, TransitionAction, UserRole, RequestStatus]> = [
    ["Draft", "submit", "Creator", "Submitted"],
    ["Submitted", "approve", "Reviewer", "Approved"],
    ["Submitted", "reject", "Reviewer", "Rejected"],
    ["Draft", "cancel", "Creator", "Cancelled"],
    ["Submitted", "cancel", "Creator", "Cancelled"],
    ["Rejected", "cancel", "Creator", "Cancelled"],
  ];

  for (const [status, action, role, expected] of validCases) {
    it(`allows ${role} to ${action} a ${status} request -> ${expected}`, () => {
      assert.equal(getNextStatus(status, action, role), expected);
    });
  }

  const forbiddenCases: Array<[RequestStatus, TransitionAction, UserRole]> = [
    ["Draft", "submit", "Reviewer"],
    ["Submitted", "approve", "Creator"],
    ["Submitted", "reject", "Creator"],
    ["Draft", "cancel", "Reviewer"],
  ];

  for (const [status, action, role] of forbiddenCases) {
    it(`forbids ${role} from ${action} on ${status}`, () => {
      assert.throws(
        () => getNextStatus(status, action, role),
        (error: unknown) =>
          error instanceof WorkflowError && error.code === "FORBIDDEN",
      );
    });
  }

  const invalidTransitionCases: Array<[RequestStatus, TransitionAction, UserRole, string]> = [
    ["Submitted", "submit", "Creator", "A Submitted request cannot be submitted."],
    ["Approved", "submit", "Creator", "An Approved request cannot be submitted."],
    ["Draft", "approve", "Reviewer", "A Draft request cannot be approved."],
    ["Approved", "approve", "Reviewer", "An Approved request cannot be approved."],
    ["Rejected", "reject", "Reviewer", "A Rejected request cannot be rejected."],
    ["Approved", "cancel", "Creator", "An Approved request cannot be cancelled."],
    ["Cancelled", "cancel", "Creator", "A Cancelled request cannot be cancelled."],
  ];

  for (const [status, action, role, expectedMessage] of invalidTransitionCases) {
    it(`blocks ${action} on ${status} by ${role}`, () => {
      assert.throws(
        () => getNextStatus(status, action, role),
        (error: unknown) =>
          error instanceof WorkflowError &&
          error.code === "INVALID_TRANSITION" &&
          error.message === expectedMessage,
      );
    });
  }
});

describe("transitionRequest ownership enforcement", () => {
  it("prevents a different Creator from modifying another Creator's request", () => {
    const request = makeRequest("Draft", "creator-1");

    assert.throws(
      () => transitionRequest(request, "submit", { id: "creator-2", role: "Creator" }),
      (error: unknown) =>
        error instanceof WorkflowError && error.code === "FORBIDDEN",
    );
  });

  it("allows the owning Creator to submit and updates timestamp", () => {
    const request = makeRequest("Draft", "creator-1");
    const updated = transitionRequest(request, "submit", {
      id: "creator-1",
      role: "Creator",
    });

    assert.equal(updated.status, "Submitted");
    assert.equal(updated.createdBy, "creator-1");
    assert.notEqual(updated.updatedAt, "");
  });
});

describe("assertCanViewRequest visibility rules", () => {
  it("allows Creators to view only their own requests and Reviewers to view all", () => {
    const request = makeRequest("Draft", "creator-1");

    assert.doesNotThrow(() =>
      assertCanViewRequest(request, { id: "creator-1", role: "Creator" }),
    );
    assert.doesNotThrow(() =>
      assertCanViewRequest(request, { id: "reviewer-1", role: "Reviewer" }),
    );
    assert.throws(
      () => assertCanViewRequest(request, { id: "creator-2", role: "Creator" }),
      (error: unknown) =>
        error instanceof WorkflowError && error.code === "FORBIDDEN",
    );
  });
});
