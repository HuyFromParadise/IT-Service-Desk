import { NextResponse, type NextRequest } from "next/server";
import { proxyErrorResponse, upstreamUnavailable } from "@/lib/server/backend";
import { getBackendBaseUrl } from "@/lib/server/refresh";
import type { RegisterRequest, UserResponse } from "@/types/api";

export async function POST(request: NextRequest) {
  let body: Partial<RegisterRequest>;
  try {
    body = (await request.json()) as Partial<RegisterRequest>;
  } catch {
    return NextResponse.json(
      { message: "Invalid request body" },
      { status: 400 },
    );
  }

  const payload: RegisterRequest = {
    fullName: typeof body.fullName === "string" ? body.fullName : "",
    email: typeof body.email === "string" ? body.email : "",
    password: typeof body.password === "string" ? body.password : "",
    ...(typeof body.departmentId === "number"
      ? { departmentId: body.departmentId }
      : {}),
  };

  try {
    const upstream = await fetch(`${getBackendBaseUrl()}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    if (!upstream.ok) return proxyErrorResponse(upstream);

    const user = (await upstream.json()) as UserResponse;
    return NextResponse.json(user, { status: 201 });
  } catch {
    return upstreamUnavailable();
  }
}
