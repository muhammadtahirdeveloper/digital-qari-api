import type { UIEventType } from "../../../types/ws.types.js";
import type { AgentRuntime } from "../../../agent/agent-runtime.js";
import type { WsEmitter } from "../emitter.js";
import { sessionManager } from "../../../services/session-manager.js";
import { contentService } from "../../../services/content-service.js";
import { childLogger } from "../../../utils/logger.js";

const log = childLogger("ui-event-handler");

/**
 * Handle UI events from the frontend (PARA_CHANGED, AYAH_SELECTED, etc.)
 * and synchronize the teaching flow accordingly.
 */
export class UIEventHandler {
  constructor(
    private sessionId: string,
    private agentRuntime: AgentRuntime,
    private emitter: WsEmitter
  ) {}

  async handleEvent(event: UIEventType, payload: Record<string, unknown>): Promise<void> {
    log.debug({ sessionId: this.sessionId, event, payload }, "UI event received");

    switch (event) {
      case "PARA_CHANGED":
        await this.handleParaChanged(payload.paraId as number);
        break;

      case "AYAH_SELECTED":
        await this.handleAyahSelected(payload.ayahSeq as number, payload.paraId as number);
        break;

      case "AYAH_HIGHLIGHTED":
        // Acknowledgment — no action needed from backend
        break;

      case "BOOK_SECTION_OPENED":
        await this.handleBookSectionOpened(payload.sectionId as number);
        break;

      case "LESSON_MODE_CHANGED":
        log.info({ sessionId: this.sessionId, mode: payload.mode }, "Lesson mode changed");
        break;

      default:
        log.warn({ event }, "Unknown UI event");
    }
  }

  private async handleParaChanged(paraId: number): Promise<void> {
    if (!paraId || paraId < 1 || paraId > 30) return;

    // Update active session state
    const session = sessionManager.getActiveSession(this.sessionId);
    if (session) {
      sessionManager.updateActiveSession(this.sessionId, {
        currentPara: paraId,
        currentAyah: 1,
      });

      // Inject context update into agent
      await this.agentRuntime.injectContextUpdate(
        paraId,
        1,
        `Student navigated to Para ${paraId}. Start from Ayah 1.`
      );
    }
  }

  private async handleAyahSelected(ayahSeq: number, paraId?: number): Promise<void> {
    const session = sessionManager.getActiveSession(this.sessionId);
    if (!session) return;

    const para = paraId ?? session.currentPara;

    sessionManager.updateActiveSession(this.sessionId, {
      currentAyah: ayahSeq,
    });

    // Confirm selection to frontend
    this.emitter.send({
      type: "UI_COMMAND",
      command: "HIGHLIGHT_AYAH",
      payload: { paraId: para, ayahSeq },
    });
  }

  private async handleBookSectionOpened(sectionId: number): Promise<void> {
    try {
      const section = await contentService.getNamazSection(sectionId);
      // Inject section content into agent context
      await this.agentRuntime.injectContextUpdate(
        0,
        sectionId,
        `Student opened Namaz section: "${section.title}". Teach this section now.`
      );
    } catch {
      log.warn({ sectionId }, "Failed to load namaz section");
    }
  }
}
