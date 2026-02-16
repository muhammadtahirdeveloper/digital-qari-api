import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import type { PersonaConfig } from "../types/agent.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("persona-builder");
const __dirname = dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = join(__dirname, "persona-templates");

// Cache loaded templates
const templateCache = new Map<string, string>();

function loadTemplate(filename: string): string {
  if (templateCache.has(filename)) {
    return templateCache.get(filename)!;
  }
  const content = readFileSync(join(TEMPLATES_DIR, filename), "utf-8");
  templateCache.set(filename, content);
  return content;
}

/**
 * Build a PersonaConfig from templates based on lesson type.
 */
export function buildPersonaConfig(lessonType: "quran" | "namaz"): PersonaConfig {
  const basePersona = loadTemplate("qari-base.md");
  const lessonInstructions =
    lessonType === "quran" ? loadTemplate("quran-lesson.md") : loadTemplate("namaz-lesson.md");
  const timeInstructions = loadTemplate("time-warnings.md");

  return {
    basePersona,
    lessonInstructions,
    timeInstructions,
    studentContext: "", // Filled by context injector
  };
}

/**
 * Assemble the full system prompt from a PersonaConfig.
 */
export function assembleSystemPrompt(config: PersonaConfig): string {
  const parts = [
    config.basePersona,
    "",
    config.lessonInstructions,
    "",
    config.timeInstructions,
    "",
  ];

  if (config.studentContext) {
    parts.push("## Current Student Context", "", config.studentContext, "");
  }

  const prompt = parts.join("\n");
  log.debug({ length: prompt.length }, "System prompt assembled");
  return prompt;
}
