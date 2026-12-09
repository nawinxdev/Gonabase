import { NextRequest, NextResponse } from "next/server";
import { sdkVerifyToken } from "@/lib/gonabase";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { token?: string };
    const result = await sdkVerifyToken(body.token || "");
    return NextResponse.json(result, { status: result.status });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Verify token failed",
      },
      { status: 500 },
    );
  }
}
