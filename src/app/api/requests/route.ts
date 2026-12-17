import { NextRequest, NextResponse } from "next/server";
import {
  errorResponse,
  getActor,
  handleWorkflowError,
  parseJson,
} from "@/lib/api";
import { createRequest, listRequests } from "@/lib/request-store";
import { createRequestSchema } from "@/lib/schemas";

export async function GET(request: NextRequest) {
  const actor = getActor(request);
  if (!actor) {
    return errorResponse(
      401,
      "UNAUTHORIZED",
      "A valid role and user id are required.",
    );
  }

  return NextResponse.json({ requests: listRequests(actor) });
}

export async function POST(request: NextRequest) {
  const actor = getActor(request);
  if (!actor) {
    return errorResponse(
      401,
      "UNAUTHORIZED",
      "A valid role and user id are required.",
    );
  }
  if (actor.role !== "Creator") {
    return errorResponse(
      403,
      "FORBIDDEN",
      "Only a Creator can create a request.",
    );
  }

  const parsed = await parseJson(request, createRequestSchema);
  if (!parsed.success) {
    return parsed.response;
  }

  try {
    const createdRequest = createRequest(parsed.data, actor);
    return NextResponse.json({ request: createdRequest }, { status: 201 });
  } catch (error) {
    return handleWorkflowError(error);
  }
}
