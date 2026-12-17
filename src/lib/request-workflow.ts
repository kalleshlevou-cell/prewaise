export const requestStatuses = [
  "Draft",
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as const;

export type RequestStatus = (typeof requestStatuses)[number];
export type UserRole = "Creator" | "Reviewer";
export type TransitionAction = "submit" | "approve" | "reject" | "cancel";

export interface WorkflowRequest {
  id: string;
  title: string;
  description: string;
  status: RequestStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Actor {
  id: string;
  role: UserRole;
}

export type WorkflowErrorCode =
  | "FORBIDDEN"
  | "INVALID_TRANSITION"
  | "NOT_FOUND";

export class WorkflowError extends Error {
  readonly code: WorkflowErrorCode;

  constructor(code: WorkflowErrorCode, message: string) {
    super(message);
    this.name = "WorkflowError";
    this.code = code;
  }
}

interface TransitionRule {
  allowedRole: UserRole;
  allowedFrom: readonly RequestStatus[];
  nextStatus: RequestStatus;
  forbiddenMessage: string;
}

const TRANSITION_RULES: Record<TransitionAction, TransitionRule> = {
  submit: {
    allowedRole: "Creator",
    allowedFrom: ["Draft"],
    nextStatus: "Submitted",
    forbiddenMessage: "Only a Creator can submit a request.",
  },
  approve: {
    allowedRole: "Reviewer",
    allowedFrom: ["Submitted"],
    nextStatus: "Approved",
    forbiddenMessage: "Only a Reviewer can approve or reject a request.",
  },
  reject: {
    allowedRole: "Reviewer",
    allowedFrom: ["Submitted"],
    nextStatus: "Rejected",
    forbiddenMessage: "Only a Reviewer can approve or reject a request.",
  },
  cancel: {
    allowedRole: "Creator",
    allowedFrom: ["Draft", "Submitted", "Rejected"],
    nextStatus: "Cancelled",
    forbiddenMessage: "Only a Creator can cancel a request.",
  },
};

const ACTION_PAST_PARTICIPLE: Record<TransitionAction, string> = {
  submit: "submitted",
  approve: "approved",
  reject: "rejected",
  cancel: "cancelled",
};

/**
 * Validates role permission and current status against centralized workflow
 * rules and returns the next status, or throws a `WorkflowError`.
 */
export function getNextStatus(
  currentStatus: RequestStatus,
  action: TransitionAction,
  role: UserRole,
): RequestStatus {
  const rule = TRANSITION_RULES[action];

  if (role !== rule.allowedRole) {
    throw new WorkflowError("FORBIDDEN", rule.forbiddenMessage);
  }

  if (!rule.allowedFrom.includes(currentStatus)) {
    throw invalidTransition(currentStatus, action);
  }

  return rule.nextStatus;
}

/**
 * Enforces read visibility rules: Reviewers can view all requests, while Creators
 * can only view requests they created.
 */
export function assertCanViewRequest(
  request: WorkflowRequest,
  actor: Actor,
): void {
  if (actor.role === "Creator" && request.createdBy !== actor.id) {
    throw new WorkflowError(
      "FORBIDDEN",
      "Creators can only view requests they created.",
    );
  }
}

/**
 * Applies a workflow transition to a request on behalf of an actor, enforcing
 * creator ownership in addition to role and status rules.
 */
export function transitionRequest(
  request: WorkflowRequest,
  action: TransitionAction,
  actor: Actor,
): WorkflowRequest {
  if (actor.role === "Creator" && request.createdBy !== actor.id) {
    throw new WorkflowError(
      "FORBIDDEN",
      "Creators can only modify requests they created.",
    );
  }

  const nextStatus = getNextStatus(request.status, action, actor.role);
  return {
    ...request,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };
}

function invalidTransition(
  currentStatus: RequestStatus,
  action: TransitionAction,
): WorkflowError {
  const article = currentStatus === "Approved" ? "An" : "A";
  return new WorkflowError(
    "INVALID_TRANSITION",
    `${article} ${currentStatus} request cannot be ${ACTION_PAST_PARTICIPLE[action]}.`,
  );
}
