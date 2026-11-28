import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{
      teamId: string;
      eventId: string;
      contributionId: string;
    }>;
  }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId, contributionId } = await context.params;
    const body = await parseJsonBody(request);
    const buffet = await services.buffet.updateContribution(
      viewer,
      teamId,
      eventId,
      contributionId,
      body
    );
    return jsonOk({ buffet });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: {
    params: Promise<{
      teamId: string;
      eventId: string;
      contributionId: string;
    }>;
  }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId, contributionId } = await context.params;
    const buffet = await services.buffet.deleteContribution(
      viewer,
      teamId,
      eventId,
      contributionId
    );
    return jsonOk({ buffet });
  } catch (error) {
    return handleApiError(error);
  }
}
