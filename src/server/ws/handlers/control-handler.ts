import { sessionManager } from "../../../services/session-manager.js";
import { sessionRepo } from "../../../db/repositories/session.repo.js";
import type { WsEmitter } from "../emitter.js";
import type { AgentRuntime } from "../../../agent/agent-runtime.js";
import { childLogger } from "../../../utils/logger.js";

const log = childLogger("control-handler");

/**
 * Handle session control messages (PAUSE, RESUME, END).
 */
export class ControlHandler {
  constructor(
    private sessionId: string,
    private agentRuntime: AgentRuntime,
    private emitter: WsEmitter
  ) {}

  async handleAction(action: "PAUSE" | "RESUME" | "END"): Promise<void> {
    log.info({ sessionId: this.sessionId, action }, "Control action received");

    switch (action) {
      case "PAUSE":
        await this.handlePause();
        break;
      case "RESUME":
        await this.handleResume();
        break;
      case "END":
        await this.handleEnd();
        break;
    }
  }

  private async handlePause(): Promise<void> {
    sessionManager.updateActiveSession(this.sessionId, { isPaused: true });
    await sessionRepo.addEvent(this.sessionId, "pause", {});

    // Notify agent
    await this.agentRuntime.injectContextUpdate(0, 0, "[SESSION PAUSED] Student has paused the lesson.");
  }

  private async handleResume(): Promise<void> {
    sessionManager.updateActiveSession(this.sessionId, { isPaused: false });
    await sessionRepo.addEvent(this.sessionId, "resume", {});

    // Notify agent
    await this.agentRuntime.injectContextUpdate(0, 0, "[SESSION RESUMED] Student has resumed. Continue where you left off.");
  }

  private async handleEnd(): Promise<void> {
    // Generate closing from agent
    const closing = await this.agentRuntime.generateClosing();

    // Send closing audio/text
    this.emitter.sendTeacherText(closing.text, true);
    if (closing.audio && closing.audio.length > 0) {
      this.emitter.sendAudio(closing.audio);
    }

    // End the session
    const summary = await sessionManager.endSession(this.sessionId, "manual");
    this.emitter.send({
      type: "SESSION_END",
      reason: "manual",
      summary: summary as unknown as Record<string, unknown>,
    });

    await this.agentRuntime.shutdown();
  }
}
