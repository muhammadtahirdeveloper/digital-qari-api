import { getRemainingSeconds } from "../utils/time.js";
import type { TimePhase, TimeState } from "../types/lesson.types.js";
import type { ServerMessage } from "../types/ws.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("time-enforcer");

// Thresholds in seconds
const WARNING_THRESHOLD = 300;   // 5 minutes
const CRITICAL_THRESHOLD = 120;  // 2 minutes
const FINAL_THRESHOLD = 60;      // 1 minute
const HARD_STOP = 0;

type TimeCallback = (message: ServerMessage) => void;

/**
 * TimeEnforcer manages countdown and warnings for a single session.
 * It periodically checks remaining time and fires events.
 */
export class TimeEnforcer {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastPhase: TimePhase = "normal";
  private warningsSent = new Set<string>();

  constructor(
    private sessionId: string,
    private endTime: Date,
    private onEvent: TimeCallback
  ) {}

  start(): void {
    // Check every 10 seconds
    this.intervalId = setInterval(() => this.check(), 10_000);
    this.check(); // Immediate first check
    log.info({ sessionId: this.sessionId, endTime: this.endTime }, "Time enforcer started");
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  getState(): TimeState {
    const remainingSeconds = getRemainingSeconds(this.endTime);
    return {
      remainingSeconds,
      phase: this.getPhase(remainingSeconds),
      startTime: new Date(), // not tracked here, caller has it
      endTime: this.endTime,
    };
  }

  private check(): void {
    const remaining = getRemainingSeconds(this.endTime);
    const phase = this.getPhase(remaining);

    // Send warnings at specific thresholds
    if (remaining <= WARNING_THRESHOLD && !this.warningsSent.has("5min")) {
      this.warningsSent.add("5min");
      this.onEvent({
        type: "TIME_WARNING",
        remainingSeconds: remaining,
        message: "5 minutes remaining. Let's try to complete this ayah.",
      });
    }

    if (remaining <= CRITICAL_THRESHOLD && !this.warningsSent.has("2min")) {
      this.warningsSent.add("2min");
      this.onEvent({
        type: "TIME_WARNING",
        remainingSeconds: remaining,
        message: "2 minutes remaining. We will wrap up soon, In Sha Allah.",
      });
    }

    if (remaining <= FINAL_THRESHOLD && !this.warningsSent.has("1min")) {
      this.warningsSent.add("1min");
      this.onEvent({
        type: "TIME_WARNING",
        remainingSeconds: remaining,
        message: "1 minute remaining. Time to close today's lesson.",
      });
    }

    if (remaining <= HARD_STOP && !this.warningsSent.has("stop")) {
      this.warningsSent.add("stop");
      this.onEvent({
        type: "SESSION_END",
        reason: "time_up",
        summary: {},
      });
      this.stop();
      log.info({ sessionId: this.sessionId }, "Session time expired — hard stop");
    }

    this.lastPhase = phase;
  }

  private getPhase(remaining: number): TimePhase {
    if (remaining <= HARD_STOP) return "overtime";
    if (remaining <= FINAL_THRESHOLD) return "critical";
    if (remaining <= WARNING_THRESHOLD) return "warning";
    return "normal";
  }

  /**
   * Get a time-awareness instruction for the agent prompt
   * based on current remaining time.
   */
  getTimeInstruction(): string {
    const remaining = getRemainingSeconds(this.endTime);
    const minutes = Math.floor(remaining / 60);

    if (remaining <= 60) {
      return `URGENT: Only ${remaining} seconds left. Say your closing dua and salam immediately. Do NOT start any new ayah.`;
    }
    if (remaining <= 120) {
      return `CRITICAL: Only ${minutes} minutes left. Finish current ayah, give brief encouragement, and begin closing.`;
    }
    if (remaining <= 300) {
      return `WARNING: ${minutes} minutes remaining. Do not start more than one new ayah. Begin winding down.`;
    }
    return `Time remaining: ${minutes} minutes. Continue teaching normally.`;
  }
}
