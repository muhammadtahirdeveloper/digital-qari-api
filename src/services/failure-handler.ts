import { sessionRepo } from "../db/repositories/session.repo.js";
import type { ServerMessage } from "../types/ws.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("failure-handler");

/**
 * Failure scenarios from sp.failure-handling.md:
 * - microphone issues
 * - network lag
 * - speech recognition failure
 * - repeated misunderstanding
 * - student inactivity
 * - background noise
 * - partial audio capture
 */

// Silence threshold in ms before triggering inactivity handling
const SILENCE_THRESHOLD_MS = 15_000;       // 15 seconds
const MAX_CONSECUTIVE_FAILURES = 3;
const MAX_SILENCE_PROMPTS = 3;

interface FailureState {
  consecutiveRecognitionFailures: number;
  silencePromptCount: number;
  lastAudioTimestamp: number;
  reportedIssues: string[];
}

export class FailureHandler {
  private state: FailureState = {
    consecutiveRecognitionFailures: 0,
    silencePromptCount: 0,
    lastAudioTimestamp: Date.now(),
    reportedIssues: [],
  };

  constructor(
    private sessionId: string,
    private onEvent: (msg: ServerMessage) => void
  ) {}

  /**
   * Called when audio chunk is received — resets silence tracking.
   */
  onAudioReceived(): void {
    this.state.lastAudioTimestamp = Date.now();
    this.state.silencePromptCount = 0;
  }

  /**
   * Called when speech recognition returns empty or garbage text.
   */
  async onRecognitionFailure(): Promise<"retry" | "pause" | "continue"> {
    this.state.consecutiveRecognitionFailures++;

    if (this.state.consecutiveRecognitionFailures >= MAX_CONSECUTIVE_FAILURES) {
      this.state.consecutiveRecognitionFailures = 0;

      this.onEvent({
        type: "ERROR",
        code: "RECOGNITION_FAILED",
        message: "I'm having trouble hearing you clearly. Can you speak a little louder and closer to the microphone?",
        recoverable: true,
      });

      await sessionRepo.addEvent(this.sessionId, "recognition_failure", {
        count: MAX_CONSECUTIVE_FAILURES,
      });

      return "retry";
    }

    return "continue";
  }

  /**
   * Called when a successful recognition occurs — resets failure counter.
   */
  onRecognitionSuccess(): void {
    this.state.consecutiveRecognitionFailures = 0;
  }

  /**
   * Check for silence / inactivity. Called periodically.
   */
  checkSilence(): void {
    const elapsed = Date.now() - this.state.lastAudioTimestamp;

    if (elapsed > SILENCE_THRESHOLD_MS) {
      this.state.silencePromptCount++;

      if (this.state.silencePromptCount === 1) {
        this.onEvent({
          type: "SILENCE_DETECTED",
          durationMs: elapsed,
        });
      } else if (this.state.silencePromptCount === 2) {
        this.onEvent({
          type: "ERROR",
          code: "STUDENT_INACTIVE",
          message: "Are you still there? Take your time, and when you're ready, please recite.",
          recoverable: true,
        });
      } else if (this.state.silencePromptCount >= MAX_SILENCE_PROMPTS) {
        this.onEvent({
          type: "ERROR",
          code: "SESSION_TIMEOUT",
          message: "It seems like you might have stepped away. The session will pause. You can resume when ready.",
          recoverable: true,
        });

        log.warn({ sessionId: this.sessionId, elapsed }, "Session auto-paused due to inactivity");
      }
    }
  }

  /**
   * Handle a user-reported issue (mic, network, noise).
   */
  async handleReportedIssue(
    issueType: "mic" | "network" | "noise" | "other",
    details?: string
  ): Promise<{ action: "pause" | "retry" | "reschedule" }> {
    this.state.reportedIssues.push(issueType);

    await sessionRepo.addEvent(this.sessionId, "issue_reported", { issueType, details });

    log.info({ sessionId: this.sessionId, issueType }, "Issue reported by client");

    // Determine action
    if (issueType === "mic") {
      this.onEvent({
        type: "ERROR",
        code: "MIC_ISSUE",
        message: "It seems there's a microphone issue. Please check your microphone settings and try again.",
        recoverable: true,
      });
      return { action: "retry" };
    }

    if (issueType === "network") {
      this.onEvent({
        type: "ERROR",
        code: "NETWORK_ISSUE",
        message: "Network seems unstable. The lesson will continue when connection improves.",
        recoverable: true,
      });
      return { action: "pause" };
    }

    if (issueType === "noise") {
      this.onEvent({
        type: "ERROR",
        code: "NOISE_ISSUE",
        message: "There seems to be background noise. Please try to find a quieter place if possible.",
        recoverable: true,
      });
      return { action: "retry" };
    }

    return { action: "retry" };
  }

  /**
   * Get recovery instruction for the agent prompt.
   */
  getRecoveryInstruction(): string | null {
    if (this.state.consecutiveRecognitionFailures > 0) {
      return "The student's audio quality is poor. Speak slowly, ask them to repeat, and be patient.";
    }
    if (this.state.reportedIssues.includes("noise")) {
      return "The student has background noise. Be understanding and ask them to repeat if unclear.";
    }
    return null;
  }
}
