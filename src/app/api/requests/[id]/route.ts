import { NextRequest, NextResponse } from "next/server";
import { errorResponse, getActor, handleWorkflowError } from "@/lib/api";
import { getRequest } from "@/lib/request-store";
import { WorkflowError } from "@/lib/request-workflow";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!getActor(request)) {
    return errorResponse(
      401,
      "UNAUTHORIZED",
      "A valid role and user id are required.",
    );
  }

  try {
    const { id } = await context.params;
    const foundRequest = getRequest(id);
    if (!foundRequest) {
      throw new WorkflowError("NOT_FOUND", "Request not found.");
    }
    return NextResponse.json({ request: foundRequest });
  } catch (error) {
    return handleWorkflowError(error);
  }
}
