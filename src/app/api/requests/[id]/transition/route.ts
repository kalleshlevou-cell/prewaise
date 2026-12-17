import { NextRequest, NextResponse } from "next/server";
import {
  errorResponse,
  getActor,
  handleWorkflowError,
  parseJson,
} from "@/lib/api";
import { applyTransition } from "@/lib/request-store";
import { transitionSchema } from "@/lib/schemas";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const actor = getActor(request);
  if (!actor) {
    return errorResponse(
      401,
      "UNAUTHORIZED",
      "A valid role and user id are required.",
    );
  }

  const parsed = await parseJson(request, transitionSchema);
  if (!parsed.success) {
    return parsed.response;
  }

  try {
    const { id } = await context.params;
    const updatedRequest = applyTransition(id, parsed.data.action, actor);
    return NextResponse.json({ request: updatedRequest });
  } catch (error) {
    return handleWorkflowError(error);
  }
}
