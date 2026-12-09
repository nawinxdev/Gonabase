import { NextRequest, NextResponse } from "next/server";

const GONABASE_URL =
  process.env.NEXT_PUBLIC_GONABASE_URL || "http://localhost:5000";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      fullName?: string;
    };

    const regRes = await fetch(`${GONABASE_URL}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: body.email,
        password: body.password,
        name: body.fullName,
      }),
      cache: "no-store",
    });

    const regJson = await regRes.json();
    return NextResponse.json(
      {
        step: "gonabase_register",
        httpStatus: regRes.status,
        ...regJson,
      },
      { status: regRes.status },
    );
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Register integration failed",
      },
      { status: 500 },
    );
  }
}
