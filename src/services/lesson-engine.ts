import { lessonRepo } from "../db/repositories/lesson.repo.js";
import { sessionRepo } from "../db/repositories/session.repo.js";
import type { LessonContext, LessonDecision, RecitationInput, MistakeRecord } from "../types/lesson.types.js";
import type { LessonPhase } from "../types/ws.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("lesson-engine");

/**
 * Core teaching flow logic.
 *
 * The lesson engine does NOT talk to OpenAI directly.
 * It provides decision logic and context that the agent runtime uses.
 *
 * Flow per session:
 *   greeting → recitation → listening → correction/encouragement → ayah advance → ... → closing
 */
export class LessonEngine {
  private mistakes: MistakeRecord[] = [];
  private ayahsCompleted = 0;
  private phase: LessonPhase = "greeting";

  constructor(private context: LessonContext) {}

  getPhase(): LessonPhase {
    return this.phase;
  }

  setPhase(phase: LessonPhase): void {
    this.phase = phase;
    log.debug({ sessionId: this.context.sessionId, phase }, "Phase changed");
  }

  getMistakes(): MistakeRecord[] {
    return this.mistakes;
  }

  getAyahsCompleted(): number {
    return this.ayahsCompleted;
  }

  /**
   * Evaluate a student recitation and decide the next action.
   */
  async evaluateRecitation(input: RecitationInput): Promise<LessonDecision> {
    const { recognizedText, expectedText, currentAyah, currentPara } = input;

    // Simple text similarity check
    const similarity = computeSimilarity(recognizedText.trim(), expectedText.trim());

    if (similarity >= 0.9) {
      // Excellent — advance
      this.ayahsCompleted++;
      const nextAyah = currentAyah + 1;

      // Check if we need to move to next para
      const para = await lessonRepo.getPara(currentPara);
      const nextPara = para && nextAyah > para.totalAyahs ? currentPara + 1 : currentPara;
      const resolvedAyah = nextPara > currentPara ? 1 : nextAyah;

      this.phase = "encouragement";

      await sessionRepo.addEvent(this.context.sessionId, "ayah_advance", {
        from: { para: currentPara, ayah: currentAyah },
        to: { para: nextPara, ayah: resolvedAyah },
      });

      return { action: "continue", nextAyah: resolvedAyah, nextPara: nextPara };
    }

    if (similarity >= 0.6) {
      // Partial — ask for partial repeat
      const mistake: MistakeRecord = {
        ayah: currentAyah,
        para: currentPara,
        expected: expectedText,
        received: recognizedText,
        type: "pronunciation",
        timestamp: new Date(),
      };
      this.mistakes.push(mistake);
      this.phase = "correction";

      await sessionRepo.addEvent(this.context.sessionId, "correction", {
        similarity,
        expected: expectedText.substring(0, 50),
      });

      return {
        action: "partial_repeat",
        ayah: currentAyah,
        para: currentPara,
        portion: findDivergencePoint(recognizedText, expectedText),
        reason: "Some words need correction. Let me help you with the pronunciation.",
      };
    }

    // Poor — full repeat
    const mistake: MistakeRecord = {
      ayah: currentAyah,
      para: currentPara,
      expected: expectedText,
      received: recognizedText,
      type: similarity < 0.3 ? "omission" : "pronunciation",
      timestamp: new Date(),
    };
    this.mistakes.push(mistake);
    this.phase = "correction";

    await sessionRepo.addEvent(this.context.sessionId, "mistake", {
      similarity,
      type: mistake.type,
    });

    return {
      action: "repeat",
      ayah: currentAyah,
      para: currentPara,
      reason: "Let's try this ayah again. Listen carefully and repeat after me.",
    };
  }

  /**
   * Get the expected text for the current ayah.
   */
  async getExpectedText(para: number, ayahSeq: number): Promise<string | null> {
    const ayah = await lessonRepo.getAyah(para, ayahSeq);
    return ayah?.textSimple ?? null;
  }

  /**
   * Build a summary of this session for the report.
   */
  getSessionSummary() {
    return {
      startPara: this.context.currentPara,
      startAyah: this.context.currentAyah,
      ayahsCompleted: this.ayahsCompleted,
      totalMistakes: this.mistakes.length,
      mistakes: this.mistakes.map((m) => ({
        para: m.para,
        ayah: m.ayah,
        type: m.type,
        expected: m.expected.substring(0, 80),
        received: m.received.substring(0, 80),
      })),
    };
  }
}

// ─── Helpers ─────────────────────────────────────────

/**
 * Simple word-level similarity (Jaccard-like).
 * In production, this would use a proper Arabic text comparison library.
 */
function computeSimilarity(a: string, b: string): number {
  const wordsA = new Set(a.split(/\s+/).filter(Boolean));
  const wordsB = new Set(b.split(/\s+/).filter(Boolean));

  if (wordsA.size === 0 && wordsB.size === 0) return 1;
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let intersection = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) intersection++;
  }

  const union = new Set([...wordsA, ...wordsB]).size;
  return intersection / union;
}

/**
 * Find where the student's recitation diverged from expected.
 */
function findDivergencePoint(received: string, expected: string): string {
  const rWords = received.split(/\s+/);
  const eWords = expected.split(/\s+/);

  for (let i = 0; i < eWords.length; i++) {
    if (rWords[i] !== eWords[i]) {
      // Return from the divergence point onward
      return eWords.slice(i).join(" ");
    }
  }
  return expected;
}
