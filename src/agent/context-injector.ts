import { studentStateService } from "../services/student-state-service.js";
import type { LessonContext } from "../types/lesson.types.js";
import { lessonRepo } from "../db/repositories/lesson.repo.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("context-injector");

/**
 * Build the student-specific context string that gets injected
 * into the agent's system prompt at session start.
 */
export async function buildStudentContext(studentId: string, lessonContext: LessonContext): Promise<string> {
  const studentSummary = await studentStateService.buildContextSummary(studentId);

  const parts = [studentSummary];

  // Add current lesson context
  if (lessonContext.lessonType === "quran") {
    parts.push("");
    parts.push(`Current lesson: Quran recitation`);
    parts.push(`Starting from: Para ${lessonContext.currentPara}, Ayah ${lessonContext.currentAyah}`);

    // Fetch the current ayah text for reference
    const ayah = await lessonRepo.getAyah(lessonContext.currentPara, lessonContext.currentAyah);
    if (ayah) {
      parts.push(`Current ayah text: ${ayah.textAr}`);
      parts.push(`Surah: ${ayah.surahName}, Ayah: ${ayah.ayahNum}`);
    }

    // Fetch a few upcoming ayahs for lookahead
    const upcoming = await lessonRepo.getAyahs(
      lessonContext.currentPara,
      lessonContext.currentAyah,
      Math.min(lessonContext.currentAyah + 4, 999)
    );
    if (upcoming.length > 1) {
      parts.push("");
      parts.push("Upcoming ayahs (for reference, do not read ahead unless the student advances):");
      for (const a of upcoming.slice(1)) {
        parts.push(`  Ayah ${a.seqInPara}: ${a.textAr}`);
      }
    }
  } else {
    parts.push("");
    parts.push(`Current lesson: Asaan Namaz / Islamic education`);
    parts.push(`Current section: ${lessonContext.namazSection ?? 1}`);

    const section = await lessonRepo.getNamazSection(lessonContext.namazSection ?? 1);
    if (section) {
      parts.push(`Section title: ${section.title}`);
      parts.push(`Content: ${section.content}`);
    }
  }

  // Add weakness awareness
  if (lessonContext.studentWeakAreas.length > 0) {
    parts.push("");
    parts.push("Known weak areas (pay extra attention to these):");
    for (const area of lessonContext.studentWeakAreas.slice(0, 5)) {
      parts.push(`  - ${area.letter} (seen ${area.frequency} times)`);
    }
  }

  const context = parts.join("\n");
  log.debug({ studentId, length: context.length }, "Student context built");
  return context;
}

/**
 * Build an updated context snippet for mid-session updates
 * (e.g., when the student advances to a new ayah).
 */
export async function buildProgressUpdate(
  para: number,
  ayah: number,
  timeInstruction: string
): Promise<string> {
  const ayahData = await lessonRepo.getAyah(para, ayah);
  const parts = [
    `[PROGRESS UPDATE]`,
    `Now at: Para ${para}, Ayah ${ayah}`,
    ayahData ? `Ayah text: ${ayahData.textAr}` : "",
    timeInstruction,
  ].filter(Boolean);

  return parts.join("\n");
}
