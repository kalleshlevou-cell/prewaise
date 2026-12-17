import {
  type Actor,
  transitionRequest,
  type TransitionAction,
  WorkflowError,
  type WorkflowRequest,
} from "@/lib/request-workflow";
import { type CreateRequestInput } from "@/lib/schemas";

type RequestStore = Map<string, WorkflowRequest>;

const globalForRequests = globalThis as unknown as {
  requestStore?: RequestStore;
};

const requests =
  globalForRequests.requestStore ?? (globalForRequests.requestStore = new Map());

export function listRequests(): WorkflowRequest[] {
  return [...requests.values()].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() -
      new Date(left.createdAt).getTime(),
  );
}

export function getRequest(id: string): WorkflowRequest | undefined {
  return requests.get(id);
}

export function createRequest(
  input: CreateRequestInput,
  actor: Actor,
): WorkflowRequest {
  const timestamp = new Date().toISOString();
  const request: WorkflowRequest = {
    id: crypto.randomUUID(),
    title: input.title,
    description: input.description,
    status: "Draft",
    createdBy: actor.id,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  requests.set(request.id, request);
  return request;
}

export function applyTransition(
  id: string,
  action: TransitionAction,
  actor: Actor,
): WorkflowRequest {
  const request = requests.get(id);
  if (!request) {
    throw new WorkflowError("NOT_FOUND", "Request not found.");
  }

  const updatedRequest = transitionRequest(request, action, actor);
  requests.set(id, updatedRequest);
  return updatedRequest;
}
