import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import {
  GET as listRequestsHandler,
  POST as createRequestHandler,
} from "@/app/api/requests/route";
import { GET as getRequestHandler } from "@/app/api/requests/[id]/route";
import { POST as transitionHandler } from "@/app/api/requests/[id]/transition/route";

function makeJsonRequest(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: string;
  } = {},
): NextRequest {
  const headers = new Headers(options.headers);
  const hasBody = options.body !== undefined || options.rawBody !== undefined;
  if (hasBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body:
      options.rawBody !== undefined
        ? options.rawBody
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
  });
}

function clearStore() {
  const globalForRequests = globalThis as unknown as {
    requestStore?: Map<string, unknown>;
  };
  globalForRequests.requestStore?.clear();
}

const creatorHeaders = {
  "x-user-role": "Creator",
  "x-user-id": "creator-1",
};

const otherCreatorHeaders = {
  "x-user-role": "Creator",
  "x-user-id": "creator-2",
};

const reviewerHeaders = {
  "x-user-role": "Reviewer",
  "x-user-id": "reviewer-1",
};

describe("Requests API routes", () => {
  beforeEach(() => {
    clearStore();
  });

  it("rejects missing or invalid actor headers with 401 UNAUTHORIZED", async () => {
    const res1 = await listRequestsHandler(
      makeJsonRequest("http://localhost/api/requests"),
    );
    assert.equal(res1.status, 401);
    const body1 = await res1.json();
    assert.equal(body1.error.code, "UNAUTHORIZED");

    const res2 = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: { "x-user-role": "Admin", "x-user-id": "user-1" },
        body: { title: "Test", description: "Test" },
      }),
    );
    assert.equal(res2.status, 401);

    const res3 = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: { "x-user-role": "Creator", "x-user-id": "   " },
        body: { title: "Test", description: "Test" },
      }),
    );
    assert.equal(res3.status, 401);
  });

  it("validates payloads with 400 VALIDATION_ERROR", async () => {
    const invalidJson = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: creatorHeaders,
        rawBody: "{not-json",
      }),
    );
    assert.equal(invalidJson.status, 400);
    assert.equal((await invalidJson.json()).error.code, "VALIDATION_ERROR");

    const blankFields = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: creatorHeaders,
        body: { title: "   ", description: "" },
      }),
    );
    assert.equal(blankFields.status, 400);
    const blankBody = await blankFields.json();
    assert.equal(blankBody.error.code, "VALIDATION_ERROR");
    assert.equal(blankBody.error.details.length, 2);
  });

  it("enforces role permissions on creation and transitions", async () => {
    const reviewerCreate = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: reviewerHeaders,
        body: { title: "Hardware", description: "New keyboard" },
      }),
    );
    assert.equal(reviewerCreate.status, 403);
    assert.equal((await reviewerCreate.json()).error.code, "FORBIDDEN");

    const createdRes = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: creatorHeaders,
        body: { title: "  Hardware  ", description: "  New keyboard  " },
      }),
    );
    assert.equal(createdRes.status, 201);
    const { request } = await createdRes.json();
    assert.equal(request.status, "Draft");
    assert.equal(request.title, "Hardware");
    assert.equal(request.description, "New keyboard");
    assert.equal(request.createdBy, "creator-1");

    const otherCreatorSubmit = await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: otherCreatorHeaders,
        body: { action: "submit" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(otherCreatorSubmit.status, 403);

    const creatorApprove = await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: creatorHeaders,
        body: { action: "approve" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(creatorApprove.status, 403);
  });

  it("supports full Draft -> Submitted -> Approved lifecycle and blocks cancelling Approved", async () => {
    const createRes = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: creatorHeaders,
        body: { title: "Cloud budget", description: "Increase monthly quota" },
      }),
    );
    const { request } = await createRes.json();

    const prematureApprove = await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: reviewerHeaders,
        body: { action: "approve" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(prematureApprove.status, 409);
    assert.equal(
      (await prematureApprove.json()).error.code,
      "INVALID_TRANSITION",
    );

    const submitRes = await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: creatorHeaders,
        body: { action: "submit" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(submitRes.status, 200);
    assert.equal((await submitRes.json()).request.status, "Submitted");

    const approveRes = await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: reviewerHeaders,
        body: { action: "approve" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(approveRes.status, 200);
    assert.equal((await approveRes.json()).request.status, "Approved");

    const cancelApproved = await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: creatorHeaders,
        body: { action: "cancel" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(cancelApproved.status, 409);
    assert.equal(
      (await cancelApproved.json()).error.code,
      "INVALID_TRANSITION",
    );

    const fetchRes = await getRequestHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}`, {
        headers: reviewerHeaders,
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(fetchRes.status, 200);
    assert.equal((await fetchRes.json()).request.status, "Approved");
  });

  it("allows cancelling Rejected requests and returns 404 for unknown IDs", async () => {
    const createRes = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: creatorHeaders,
        body: { title: "Travel", description: "Conference trip" },
      }),
    );
    const { request } = await createRes.json();

    await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: creatorHeaders,
        body: { action: "submit" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );

    const rejectRes = await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: reviewerHeaders,
        body: { action: "reject" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(rejectRes.status, 200);
    assert.equal((await rejectRes.json()).request.status, "Rejected");

    const cancelRes = await transitionHandler(
      makeJsonRequest(`http://localhost/api/requests/${request.id}/transition`, {
        method: "POST",
        headers: creatorHeaders,
        body: { action: "cancel" },
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
    assert.equal(cancelRes.status, 200);
    assert.equal((await cancelRes.json()).request.status, "Cancelled");

    const notFoundGet = await getRequestHandler(
      makeJsonRequest("http://localhost/api/requests/missing-id", {
        headers: creatorHeaders,
      }),
      { params: Promise.resolve({ id: "missing-id" }) },
    );
    assert.equal(notFoundGet.status, 404);
    assert.equal((await notFoundGet.json()).error.code, "NOT_FOUND");
  });

  it("scopes list and detail visibility for Creators while Reviewers see all requests", async () => {
    const firstCreate = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: creatorHeaders,
        body: { title: "Creator 1 Draft", description: "Owned by creator-1" },
      }),
    );
    const { request: firstRequest } = await firstCreate.json();

    const secondCreate = await createRequestHandler(
      makeJsonRequest("http://localhost/api/requests", {
        method: "POST",
        headers: otherCreatorHeaders,
        body: { title: "Creator 2 Draft", description: "Owned by creator-2" },
      }),
    );
    const { request: secondRequest } = await secondCreate.json();

    const creatorOneList = await listRequestsHandler(
      makeJsonRequest("http://localhost/api/requests", {
        headers: creatorHeaders,
      }),
    );
    assert.equal(creatorOneList.status, 200);
    const creatorOneBody = await creatorOneList.json();
    assert.equal(creatorOneBody.requests.length, 1);
    assert.equal(creatorOneBody.requests[0].id, firstRequest.id);

    const creatorTwoList = await listRequestsHandler(
      makeJsonRequest("http://localhost/api/requests", {
        headers: otherCreatorHeaders,
      }),
    );
    assert.equal(creatorTwoList.status, 200);
    const creatorTwoBody = await creatorTwoList.json();
    assert.equal(creatorTwoBody.requests.length, 1);
    assert.equal(creatorTwoBody.requests[0].id, secondRequest.id);

    const reviewerList = await listRequestsHandler(
      makeJsonRequest("http://localhost/api/requests", {
        headers: reviewerHeaders,
      }),
    );
    assert.equal(reviewerList.status, 200);
    assert.equal((await reviewerList.json()).requests.length, 2);

    const forbiddenGet = await getRequestHandler(
      makeJsonRequest(`http://localhost/api/requests/${firstRequest.id}`, {
        headers: otherCreatorHeaders,
      }),
      { params: Promise.resolve({ id: firstRequest.id }) },
    );
    assert.equal(forbiddenGet.status, 403);
    assert.equal((await forbiddenGet.json()).error.code, "FORBIDDEN");
  });
});
