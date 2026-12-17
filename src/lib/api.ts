import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { roleSchema } from "@/lib/schemas";
import { type Actor, WorkflowError } from "@/lib/request-workflow";

type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "INTERNAL_ERROR";

export function errorResponse(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: unknown,
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details === undefined ? {} : { details }),
      },
    },
    { status },
  );
}

export function getActor(request: NextRequest): Actor | null {
  const roleResult = roleSchema.safeParse(
    request.headers.get("x-user-role"),
  );
  const id = request.headers.get("x-user-id")?.trim();

  if (!roleResult.success || !id) {
    return null;
  }

  return { id, role: roleResult.data };
}

export async function parseJson<T>(
  request: NextRequest,
  schema: z.ZodType<T>,
): Promise<
  { success: true; data: T } | { success: false; response: NextResponse }
> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      success: false,
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Request body must contain valid JSON.",
      ),
    };
  }

  const result = schema.safeParse(body);
  if (!result.success) {
    return {
      success: false,
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Invalid request payload.",
        formatZodIssues(result.error),
      ),
    };
  }

  return { success: true, data: result.data };
}

export function handleWorkflowError(error: unknown): NextResponse {
  if (error instanceof WorkflowError) {
    const status =
      error.code === "NOT_FOUND"
        ? 404
        : error.code === "FORBIDDEN"
          ? 403
          : 409;
    return errorResponse(status, error.code, error.message);
  }

  console.error(error);
  return errorResponse(
    500,
    "INTERNAL_ERROR",
    "An unexpected error occurred.",
  );
}

function formatZodIssues(error: ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));
}
