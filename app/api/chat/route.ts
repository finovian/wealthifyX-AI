
import { NextRequest, NextResponse } from "next/server";
import { runAgent } from "@/agent/agent";
import { saveMessage, getHistory, initDB } from "@/agent/db";
import { isRateLimited } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    if (await isRateLimited(ip)) {
      return NextResponse.json({ error: "Too many messages. Please wait a bit and try again." }, { status: 429 });
    }

    const { message, sessionId, userId } = await req.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }
    if (message.length > 2000) {
      return NextResponse.json({ error: "Message too long (max 2000 chars)" }, { status: 400 });
    }

    if (!sessionId || !userId) {
      return NextResponse.json({ error: "Session and User ID are required" }, { status: 400 });
    }

    await initDB();
    await saveMessage(userId, sessionId, "user", message);

    const dbHistory = await getHistory(sessionId, 10);

    const historyForModel = dbHistory.map(m => ({
      role: (m.role === "assistant" ? "assistant" : "user") as "assistant" | "user",
      content: m.content
    })).filter(m => m.content !== message);


    const result = await runAgent(message, sessionId, historyForModel ?? []);

    await saveMessage(userId, sessionId, "assistant", result.answer);

    return NextResponse.json(result);
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    const errorStatus = (err as { status?: number }).status;
    console.error("[Agent API Error]", errorMessage, errorStatus, err);

    return NextResponse.json(
      { error: `AI assistant error: ${errorMessage}` },
      { status: 500 }
    );
  }
}


export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");

  if (!sessionId) {
    return NextResponse.json({ error: "Session ID is required" }, { status: 400 });
  }

  try {
    const history = await getHistory(sessionId, 50);
    return NextResponse.json({ history });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "An unknown error occurred";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}