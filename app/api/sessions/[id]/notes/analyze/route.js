import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { isVercel, getReviewSessionById, getShotsForEpisode } from "@/lib/db";
import { INTAKE_PROMPT } from "@/lib/prompts/intake-prompt";
import {
  buildUserMessage,
  parseAiReply,
  reconcileShotCode,
} from "@/lib/notesIntake";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const VALID_SOURCES = new Set(["director", "client"]);

// Analyzes notes text with the AI and returns proposed items. Nothing is
// saved here — saving only happens via POST /notes, once the coordinator
// has reviewed (and optionally edited) each proposed item.
export async function POST(request, { params }) {
  if (isVercel) {
    return NextResponse.json(
      { error: "Demo mode: no local database." },
      { status: 400 }
    );
  }

  try {
    const { id } = await params;
    const session = getReviewSessionById(Number(id));

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const body = await request.json();
    const source = body.source?.toString().trim().toLowerCase();
    const notesText = body.notesText?.toString().trim();

    if (!VALID_SOURCES.has(source)) {
      return NextResponse.json(
        { error: "source must be 'director' or 'client'." },
        { status: 400 }
      );
    }
    if (!notesText) {
      return NextResponse.json(
        { error: "Paste or upload some notes text first." },
        { status: 400 }
      );
    }

    const shotCodes = getShotsForEpisode(session.show_code, session.episode_code);

    const userMessage = buildUserMessage({
      showCode: session.show_code,
      episodeCode: session.episode_code,
      department: session.department,
      passNumber: session.pass_number,
      source,
      shotCodes,
      notesText,
    });

    const message = await anthropic.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 4096,
      system: INTAKE_PROMPT,
      messages: [{ role: "user", content: userMessage }],
      thinking: { type: "disabled" },
    });

    if (message.stop_reason === "max_tokens") {
      return NextResponse.json(
        { error: "The notes were too long to read in one go." },
        { status: 400 }
      );
    }

    const replyText = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    let rawItems;
    try {
      rawItems = parseAiReply(replyText);
    } catch (err) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }

    const validShotCodes = new Set(shotCodes);
    const items = rawItems.map((item) => reconcileShotCode(item, validShotCodes));

    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't analyze these notes." },
      { status: 500 }
    );
  }
}
