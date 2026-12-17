import { NextRequest, NextResponse } from "next/server";
import { errorResponse, getActor, handleWorkflowError } from "@/lib/api";
import { getRequest } from "@/lib/request-store";

export async function GET(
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

  try {
    const { id } = await context.params;
    const foundRequest = getRequest(id, actor);
    return NextResponse.json({ request: foundRequest });
  } catch (error) {
    return handleWorkflowError(error);
  }
}
