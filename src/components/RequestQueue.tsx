"use client";

import {
  type TransitionAction,
  type UserRole,
  type WorkflowRequest,
} from "@/lib/request-workflow";
import { type StatusMessage } from "@/lib/request-client";

interface RequestQueueProps {
  role: UserRole;
  actorId: string;
  requests: WorkflowRequest[];
  statusMessage: StatusMessage | null;
  isBusy: boolean;
  emptyMessage: string;
  onTransition: (id: string, action: TransitionAction) => Promise<void>;
}

export function RequestQueue({
  role,
  actorId,
  requests,
  statusMessage,
  isBusy,
  emptyMessage,
  onTransition,
}: RequestQueueProps) {
  return (
    <>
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
                    request.createdBy === actorId && (
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Submit ${request.title}`}
                        onClick={() => void onTransition(request.id, "submit")}
                      >
                        Submit
                      </button>
                    )}
                  {role === "Creator" &&
                    request.status !== "Approved" &&
                    request.status !== "Cancelled" &&
                    request.createdBy === actorId && (
                      <button
                        className="danger"
                        type="button"
                        disabled={isBusy}
                        aria-label={`Cancel ${request.title}`}
                        onClick={() => void onTransition(request.id, "cancel")}
                      >
                        Cancel
                      </button>
                    )}
                  {role === "Reviewer" && request.status === "Submitted" && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Approve ${request.title}`}
                        onClick={() => void onTransition(request.id, "approve")}
                      >
                        Approve
                      </button>
                      <button
                        className="danger"
                        type="button"
                        disabled={isBusy}
                        aria-label={`Reject ${request.title}`}
                        onClick={() => void onTransition(request.id, "reject")}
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
        <p className="empty">{emptyMessage}</p>
      )}
    </>
  );
}
