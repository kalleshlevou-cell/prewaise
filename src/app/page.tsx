"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  TransitionAction,
  UserRole,
  WorkflowRequest,
} from "@/lib/request-workflow";

type ApiErrorDetail = {
  field: string;
  message: string;
};

type ApiError = {
  error?: {
    code?: string;
    message?: string;
    details?: ApiErrorDetail[];
  };
};

type StatusMessage = {
  tone: "success" | "error";
  text: string;
};

type FieldErrors = {
  title?: string;
  description?: string;
};

const actorIds: Record<UserRole, string> = {
  Creator: "creator-1",
  Reviewer: "reviewer-1",
};

const actionSuccessLabels: Record<TransitionAction, string> = {
  submit: "submitted",
  approve: "approved",
  reject: "rejected",
  cancel: "cancelled",
};

function validateField(
  field: keyof FieldErrors,
  value: string,
): string | undefined {
  const trimmed = value.trim();
  if (field === "title") {
    if (!trimmed) return "Title is required.";
    if (trimmed.length > 120) return "Title must be 120 characters or fewer.";
    return undefined;
  }
  if (!trimmed) return "Description is required.";
  if (trimmed.length > 1000) {
    return "Description must be 1000 characters or fewer.";
  }
  return undefined;
}

function formatApiError(data: ApiError, fallback: string): string {
  const baseMessage = data.error?.message ?? fallback;
  const details = data.error?.details;
  if (!details || details.length === 0) {
    return baseMessage;
  }
  return `${baseMessage} ${details.map((item) => item.message).join(" ")}`;
}

export default function Home() {
  const [role, setRole] = useState<UserRole>("Creator");
  const [requests, setRequests] = useState<WorkflowRequest[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [dirtyFields, setDirtyFields] = useState<{
    title?: boolean;
    description?: boolean;
  }>({});
  const [statusMessage, setStatusMessage] = useState<StatusMessage | null>(
    null,
  );
  const [isBusy, setIsBusy] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const descriptionInputRef = useRef<HTMLTextAreaElement>(null);

  const headers = useCallback(
    () => ({
      "Content-Type": "application/json",
      "x-user-role": role,
      "x-user-id": actorIds[role],
    }),
    [role],
  );

  const loadRequests = useCallback(async () => {
    try {
      const response = await fetch("/api/requests", {
        headers: headers(),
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
      if ("requests" in data) {
        setRequests(data.requests);
      }
    } catch (error) {
      setStatusMessage({
        tone: "error",
        text:
          error instanceof Error ? error.message : "Unable to load requests.",
      });
    }
  }, [headers]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      void loadRequests();
    }, 0);

    return () => clearTimeout(timeout);
  }, [loadRequests]);

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    setStatusMessage(null);
    setFieldErrors({});
    setDirtyFields({});
  }

  function handleTitleChange(value: string) {
    setTitle(value);
    setDirtyFields((prev) => ({ ...prev, title: true }));
    if (fieldErrors.title && !validateField("title", value)) {
      setFieldErrors((prev) => ({ ...prev, title: undefined }));
    }
  }

  function handleDescriptionChange(value: string) {
    setDescription(value);
    setDirtyFields((prev) => ({ ...prev, description: true }));
    if (fieldErrors.description && !validateField("description", value)) {
      setFieldErrors((prev) => ({ ...prev, description: undefined }));
    }
  }

  async function createRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const titleError = validateField("title", title);
    const descriptionError = validateField("description", description);
    if (titleError || descriptionError) {
      setFieldErrors({ title: titleError, description: descriptionError });
      if (titleError) {
        titleInputRef.current?.focus();
      } else {
        descriptionInputRef.current?.focus();
      }
      return;
    }

    setIsBusy(true);
    setStatusMessage(null);
    setFieldErrors({});

    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ title, description }),
      });
      const data = (await response.json()) as ApiError;
      if (!response.ok) {
        const nextErrors: FieldErrors = {};
        for (const detail of data.error?.details ?? []) {
          if (detail.field === "title" || detail.field === "description") {
            nextErrors[detail.field] = detail.message;
          }
        }
        if (nextErrors.title || nextErrors.description) {
          setFieldErrors(nextErrors);
        }
        throw new Error(formatApiError(data, "Unable to create request."));
      }

      setTitle("");
      setDescription("");
      setDirtyFields({});
      setStatusMessage({ tone: "success", text: "Draft created." });
      await loadRequests();
    } catch (error) {
      setStatusMessage({
        tone: "error",
        text:
          error instanceof Error ? error.message : "Unable to create request.",
      });
    } finally {
      setIsBusy(false);
    }
  }

  async function transitionRequest(id: string, action: TransitionAction) {
    setIsBusy(true);
    setStatusMessage(null);

    try {
      const response = await fetch(`/api/requests/${id}/transition`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ action }),
      });
      const data = (await response.json()) as ApiError;
      if (!response.ok) {
        throw new Error(formatApiError(data, "Transition failed."));
      }
      setStatusMessage({
        tone: "success",
        text: `Request ${actionSuccessLabels[action]}.`,
      });
      await loadRequests();
    } catch (error) {
      setStatusMessage({
        tone: "error",
        text: error instanceof Error ? error.message : "Transition failed.",
      });
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <main>
      <header className="site-header">
        <div>
          <p className="eyebrow">Controlled request management</p>
          <h1>Request Workflow</h1>
        </div>
        <div
          className="role-switch"
          role="group"
          aria-label="Choose current role"
        >
          {(["Creator", "Reviewer"] as UserRole[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={role === option}
              className={role === option ? "active" : ""}
              onClick={() => handleRoleChange(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </header>

      <div className="layout">
        <section className="panel create-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Creator workspace</p>
              <h2 id="create-request-heading">Create a request</h2>
            </div>
            <span className="role-pill">
              {role} ({actorIds[role]})
            </span>
          </div>

          {role === "Creator" ? (
            <form
              onSubmit={createRequest}
              aria-labelledby="create-request-heading"
              noValidate
            >
              <div className="field">
                <label htmlFor="title">
                  Title <span aria-hidden="true">*</span>
                </label>
                <span id="title-hint" className="field-hint">
                  1 to 120 characters.
                </span>
                <input
                  ref={titleInputRef}
                  id="title"
                  name="title"
                  value={title}
                  onChange={(event) => handleTitleChange(event.target.value)}
                  onBlur={() => {
                    if (dirtyFields.title) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        title: validateField("title", title),
                      }));
                    }
                  }}
                  maxLength={120}
                  required
                  aria-invalid={fieldErrors.title ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.title ? "title-hint title-error" : "title-hint"
                  }
                  placeholder="e.g. Procurement approval"
                />
                {fieldErrors.title && (
                  <p id="title-error" className="field-error">
                    <span aria-hidden="true">!</span> Error: {fieldErrors.title}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="description">
                  Description <span aria-hidden="true">*</span>
                </label>
                <span id="description-hint" className="field-hint">
                  1 to 1000 characters.
                </span>
                <textarea
                  ref={descriptionInputRef}
                  id="description"
                  name="description"
                  value={description}
                  onChange={(event) =>
                    handleDescriptionChange(event.target.value)
                  }
                  onBlur={() => {
                    if (dirtyFields.description) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        description: validateField("description", description),
                      }));
                    }
                  }}
                  maxLength={1000}
                  required
                  rows={5}
                  aria-invalid={fieldErrors.description ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.description
                      ? "description-hint description-error"
                      : "description-hint"
                  }
                  placeholder="Describe the request..."
                />
                {fieldErrors.description && (
                  <p id="description-error" className="field-error">
                    <span aria-hidden="true">!</span> Error:{" "}
                    {fieldErrors.description}
                  </p>
                )}
              </div>

              <button className="primary" type="submit" disabled={isBusy}>
                Create draft
              </button>
            </form>
          ) : (
            <div className="role-note">
              Switch to Creator to create and submit requests.
            </div>
          )}
        </section>

        <section className="panel requests-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Live queue</p>
              <h2>Requests</h2>
            </div>
            <span>{requests.length} total</span>
          </div>

          <div
            className={`message${statusMessage ? ` message-${statusMessage.tone}` : ""}`}
            role={statusMessage?.tone === "error" ? "alert" : "status"}
            aria-live={statusMessage?.tone === "error" ? "assertive" : "polite"}
          >
            {statusMessage && (
              <>
                <span className="message-prefix">
                  {statusMessage.tone === "error" ? "Error:" : "Success:"}
                </span>{" "}
                {statusMessage.text}
              </>
            )}
          </div>

          {requests.length > 0 ? (
            <ul className="request-list" role="list">
              {requests.map((request) => (
                <li key={request.id}>
                  <article className="request-card">
                    <div className="request-top">
                      <div>
                        <h3>{request.title}</h3>
                        <p>{request.description}</p>
                      </div>
                      <span
                        className={`status status-${request.status.toLowerCase()}`}
                      >
                        {request.status}
                      </span>
                    </div>
                    <div className="request-meta">
                      <span>Created by {request.createdBy}</span>
                      <span>{new Date(request.updatedAt).toLocaleString()}</span>
                    </div>
                    <div className="actions">
                      {role === "Creator" &&
                        request.status === "Draft" &&
                        request.createdBy === actorIds.Creator && (
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Submit ${request.title}`}
                            onClick={() =>
                              void transitionRequest(request.id, "submit")
                            }
                          >
                            Submit
                          </button>
                        )}
                      {role === "Creator" &&
                        request.status !== "Approved" &&
                        request.status !== "Cancelled" &&
                        request.createdBy === actorIds.Creator && (
                          <button
                            className="danger"
                            type="button"
                            disabled={isBusy}
                            aria-label={`Cancel ${request.title}`}
                            onClick={() =>
                              void transitionRequest(request.id, "cancel")
                            }
                          >
                            Cancel
                          </button>
                        )}
                      {role === "Reviewer" &&
                        request.status === "Submitted" && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Approve ${request.title}`}
                              onClick={() =>
                                void transitionRequest(request.id, "approve")
                              }
                            >
                              Approve
                            </button>
                            <button
                              className="danger"
                              type="button"
                              disabled={isBusy}
                              aria-label={`Reject ${request.title}`}
                              onClick={() =>
                                void transitionRequest(request.id, "reject")
                              }
                            >
                              Reject
                            </button>
                          </>
                        )}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">No requests yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}
