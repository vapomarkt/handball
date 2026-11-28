import { requireViewerContext } from "@/infrastructure/auth/session";
import { handleApiError } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function GET(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { userId } = await context.params;
    const avatar = await services.userAvatar.getUserAvatarBinary(viewer, userId);
    if (!avatar) {
      return new Response("Profilbild nicht gefunden.", { status: 404 });
    }

    const body = Buffer.from(avatar.data);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": avatar.mimeType,
        "Content-Length": String(body.byteLength),
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
