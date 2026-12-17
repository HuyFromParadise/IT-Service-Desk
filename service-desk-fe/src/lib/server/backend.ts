import { NextResponse } from "next/server";

/**
 * Copy an upstream error into a same-origin JSON response, preserving the
 * backend's `message`/`validationErrors` shape that `toApiError` understands.
 */
export async function proxyErrorResponse(
  upstream: Response,
): Promise<NextResponse> {
  const text = await upstream.text();
  try {
    const data: unknown = JSON.parse(text);
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      {
        status: upstream.status,
        message:
          text.trim() ||
          upstream.statusText ||
          `Request failed with status ${upstream.status}`,
      },
      { status: upstream.status },
    );
  }
}

export function upstreamUnavailable(): NextResponse {
  return NextResponse.json(
    { message: "Unable to reach the service. Please try again." },
    { status: 502 },
  );
}
