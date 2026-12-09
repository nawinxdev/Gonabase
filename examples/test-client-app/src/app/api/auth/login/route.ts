import { NextRequest, NextResponse } from "next/server";
import { sdkGetUser, sdkVerifyToken } from "@/lib/gonabase";

const GONABASE_URL =
  process.env.NEXT_PUBLIC_GONABASE_URL || "http://localhost:5000";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };

    const loginRes = await fetch(`${GONABASE_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: body.email,
        password: body.password,
      }),
      cache: "no-store",
    });

    const loginJson = (await loginRes.json()) as {
      status: string;
      message?: string;
      data?: {
        accessToken?: string;
        mfaRequired?: boolean;
        user?: Record<string, unknown>;
      };
    };

    if (!loginRes.ok || !loginJson.data?.accessToken) {
      return NextResponse.json(
        {
          step: "gonabase_login",
          status: loginRes.status,
          ...loginJson,
        },
        { status: loginRes.status },
      );
    }

    const accessToken = loginJson.data.accessToken;
    const verifyResult = await sdkVerifyToken(accessToken);

    let userResult = null;
    if (verifyResult.ok && verifyResult.body.data?.claims?.userId) {
      userResult = await sdkGetUser(verifyResult.body.data.claims.userId);
    }

    return NextResponse.json({
      status: "success",
      login: {
        httpStatus: loginRes.status,
        accessToken,
        user: loginJson.data.user,
      },
      sdkVerifyToken: verifyResult,
      sdkGetUser: userResult,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Login integration failed",
      },
      { status: 500 },
    );
  }
}
