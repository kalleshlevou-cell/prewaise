import {
  type Actor,
  type TransitionAction,
  type WorkflowRequest,
} from "@/lib/request-workflow";

export type ApiErrorDetail = {
  field: string;
  message: string;
};

export type ApiError = {
  error?: {
    code?: string;
    message?: string;
    details?: ApiErrorDetail[];
  };
};

export type StatusMessage = {
  tone: "success" | "error";
  text: string;
};

export const actionSuccessLabels: Record<TransitionAction, string> = {
  submit: "submitted",
  approve: "approved",
  reject: "rejected",
  cancel: "cancelled",
};

export function formatApiError(data: ApiError, fallback: string): string {
  const baseMessage = data.error?.message ?? fallback;
  const details = data.error?.details;
  if (!details || details.length === 0) {
    return baseMessage;
  }
  return `${baseMessage} ${details.map((item) => item.message).join(" ")}`;
}

function actorHeaders(actor: Actor): HeadersInit {
  return {
    "Content-Type": "application/json",
    "x-user-role": actor.role,
    "x-user-id": actor.id,
  };
}

export async function fetchRequestsForActor(
  actor: Actor,
): Promise<WorkflowRequest[]> {
  const response = await fetch("/api/requests", {
    headers: actorHeaders(actor),
    cache: "no-store",
  });
  const data = (await response.json()) as
    | { requests: WorkflowRequest[] }
    | ApiError;

  if (!response.ok) {
    throw new Error(
      formatApiError(data as ApiError, "Unable to load requests."),
    );
  }

  return "requests" in data ? data.requests : [];
}

export async function createDraftForActor(
  title: string,
  description: string,
  actor: Actor,
): Promise<WorkflowRequest> {
  const response = await fetch("/api/requests", {
    method: "POST",
    headers: actorHeaders(actor),
    body: JSON.stringify({ title, description }),
  });
  const data = (await response.json()) as { request: WorkflowRequest } | ApiError;

  if (!response.ok) {
    const error = new Error(
      formatApiError(data as ApiError, "Unable to create request."),
    ) as Error & { details?: ApiErrorDetail[] };
    error.details = (data as ApiError).error?.details;
    throw error;
  }

  return (data as { request: WorkflowRequest }).request;
}

export async function transitionRequestForActor(
  id: string,
  action: TransitionAction,
  actor: Actor,
): Promise<WorkflowRequest> {
  const response = await fetch(`/api/requests/${id}/transition`, {
    method: "POST",
    headers: actorHeaders(actor),
    body: JSON.stringify({ action }),
  });
  const data = (await response.json()) as { request: WorkflowRequest } | ApiError;

  if (!response.ok) {
    throw new Error(formatApiError(data as ApiError, "Transition failed."));
  }

  return (data as { request: WorkflowRequest }).request;
}
