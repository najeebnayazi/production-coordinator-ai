import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import {
  isVercel,
  getReviewSessionById,
  getNotesForSession,
  findReviewSession,
  getNotesMilestonesForDepartment,
  getFlagsForSession,
  deleteNonEditedFlagsForSession,
  insertFlag,
  markFlagsPreparedNow,
} from "@/lib/db";
import { FLAGS_PROMPT } from "@/lib/prompts/flags-prompt";
import {
  buildFlagsUserMessage,
  parseFlagsReply,
  reconcileFlagsReply,
} from "@/lib/flagsIntake";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// "Prepare for review": sends every confirmed note in this session (plus
// the previous pass's, for comparison) to the AI in one call, then saves
// the returned flags. Re-running replaces non-edited flags and keeps
// coordinator-edited ones, per note+flag_type.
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

    // The milestone immediately before this one, by position among this
    // department's current notes milestones (not pass_number arithmetic,
    // since milestone — not pass_number — is the source of truth).
    const milestoneOrder = getNotesMilestonesForDepartment(session.department);
    const milestoneIndex = milestoneOrder.indexOf(session.milestone);
    const previousMilestone = milestoneIndex > 0 ? milestoneOrder[milestoneIndex - 1] : null;

    const previousSession = previousMilestone
      ? findReviewSession({
          showCode: session.show_code,
          episodeCode: session.episode_code,
          department: session.department,
          milestone: previousMilestone,
        })
      : null;

    const previousNotes = previousSession
      ? getNotesForSession(previousSession.id).filter((note) => note.shot_code !== null)
      : null;

    const userMessage = buildFlagsUserMessage({
      department: session.department,
      currentNotes,
      previousNotes,
    });

    const message = await anthropic.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 4096,
      thinking: { type: "disabled" },
      system: FLAGS_PROMPT,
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
      results = parseFlagsReply(replyText);
    } catch (err) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }

    const validNoteIds = currentNotes.map((note) => note.id);
    const { flags, problems } = reconcileFlagsReply(results, validNoteIds);

    // A flag already locked in by the coordinator (is_edited = 1) blocks a
    // fresh AI flag of the same type on the same note — never duplicate it.
    const existingFlags = getFlagsForSession(session.id);
    const protectedPairs = new Set(
      existingFlags
        .filter((flag) => flag.is_edited === 1)
        .map((flag) => `${flag.note_id}:${flag.flag_type}`)
    );

    deleteNonEditedFlagsForSession(session.id);

    let savedCount = 0;
    for (const flag of flags) {
      if (protectedPairs.has(`${flag.noteId}:${flag.flagType}`)) continue;

      insertFlag({
        noteId: flag.noteId,
        flagType: flag.flagType,
        flagDetail: flag.flagDetail,
        confidence: flag.confidence,
      });
      savedCount++;
    }

    const flagsPreparedAt = markFlagsPreparedNow(session.id);

    return NextResponse.json({
      savedCount,
      problems,
      flags: getFlagsForSession(session.id),
      hadPreviousPass: previousSession !== null,
      flagsPreparedAt,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't prepare this session for review." },
      { status: 500 }
    );
  }
}
