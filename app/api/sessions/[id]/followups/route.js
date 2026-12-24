import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import {
  isVercel,
  getReviewSessionById,
  getNotesForSession,
  getResponsesForSession,
  getShotsForEpisode,
  replaceFollowupsForSession,
  markFollowupsPreparedNow,
} from "@/lib/db";
import { FOLLOWUPS_PROMPT } from "@/lib/prompts/followups-prompt";
import {
  buildFollowupsUserMessage,
  parseFollowupsReply,
  reconcileFollowupsReply,
} from "@/lib/followupsIntake";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// "Prepare follow-ups": sends every confirmed note in this session, each
// with its response, to the AI in one call, then saves the returned
// follow-ups. Re-running replaces every not-yet-done follow-up and keeps
// done ones, same as flags keeps coordinator-edited ones.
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

    const currentNotes = getNotesForSession(session.id).filter(
      (note) => note.shot_code !== null
    );

    if (currentNotes.length === 0) {
      return NextResponse.json(
        { error: "There are no confirmed notes in this session yet." },
        { status: 400 }
      );
    }

    const responses = getResponsesForSession(session.id);

    const userMessage = buildFollowupsUserMessage({
      department: session.department,
      milestone: session.milestone,
      notes: currentNotes,
      responses,
    });

    const message = await anthropic.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 4096,
      thinking: { type: "disabled" },
      system: FOLLOWUPS_PROMPT,
      messages: [{ role: "user", content: userMessage }],
    });

    if (message.stop_reason === "max_tokens") {
      return NextResponse.json(
        { error: "There were too many notes to read in one go." },
        { status: 400 }
      );
    }

    const replyText = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    let results;
    try {
      results = parseFollowupsReply(replyText);
    } catch (err) {
      return NextResponse.json({ error: err.message, rawReply: replyText }, { status: 400 });
    }

    const validNoteIds = currentNotes.map((note) => note.id);
    const validShots = [
      ...getShotsForEpisode(session.show_code, session.episode_code),
      "GENERAL",
    ];
    const { followups, problems } = reconcileFollowupsReply(results, validNoteIds, validShots);

    const saved = replaceFollowupsForSession(session.id, followups);
    const followupsPreparedAt = markFollowupsPreparedNow(session.id);

    return NextResponse.json({
      savedCount: followups.length,
      problems,
      followups: saved,
      followupsPreparedAt,
      rawReply: replyText,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't prepare follow-ups for this session." },
      { status: 500 }
    );
  }
}
