import type { AgentAction } from "../types/agent.types.js";
import type { ServerMessage } from "../types/ws.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("response-interceptor");

/**
 * The response interceptor sits between the OpenAI agent and the WebSocket client.
 * It parses tool calls from the agent and translates them into:
 * 1. Lesson engine updates (ayah advancement, mistake recording)
 * 2. UI commands sent to the frontend
 * 3. Session state changes
 */
export class ResponseInterceptor {
  private pendingActions: AgentAction[] = [];

  /**
   * Process a tool call from the OpenAI agent.
   * Returns actions that the session gateway should execute.
   */
  processToolCall(name: string, args: Record<string, unknown>): AgentAction[] {
    const actions: AgentAction[] = [];

    switch (name) {
      case "advance_ayah": {
        const nextPara = (args.next_para as number) ?? args.nextPara;
        const nextAyah = (args.next_ayah as number) ?? args.nextAyah;
        actions.push({ type: "advance_ayah", nextPara, nextAyah });
        actions.push({ type: "highlight_ayah", para: nextPara, ayah: nextAyah });
        break;
      }

      case "record_mistake": {
        actions.push({
          type: "record_mistake",
          mistake: {
            expected: args.expected as string,
            received: args.received as string,
            mistakeType: (args.mistake_type as string) ?? "pronunciation",
          },
        });
        break;
      }

      case "give_encouragement": {
        actions.push({
          type: "encouragement",
          message: args.message as string,
        });
        actions.push({
          type: "show_popup",
          content: args.message as string,
          duration: 3000,
        });
        break;
      }

      case "navigate_to_para": {
        actions.push({
          type: "navigate_para",
          paraId: args.para_id as number,
        });
        break;
      }

      case "end_lesson": {
        actions.push({
          type: "end_session",
          reason: (args.reason as string) ?? "completed",
        });
        break;
      }

      default:
        log.warn({ name, args }, "Unknown tool call from agent");
    }

    this.pendingActions.push(...actions);
    return actions;
  }

  /**
   * Convert an AgentAction into a ServerMessage to send via WebSocket.
   */
  actionToMessage(action: AgentAction): ServerMessage | null {
    switch (action.type) {
      case "highlight_ayah":
        return {
          type: "UI_COMMAND",
          command: "HIGHLIGHT_AYAH",
          payload: { paraId: action.para, ayahSeq: action.ayah },
        };

      case "navigate_para":
        return {
          type: "UI_COMMAND",
          command: "NAVIGATE_PARA",
          payload: { paraId: action.paraId },
        };

      case "show_popup":
        return {
          type: "UI_COMMAND",
          command: "SHOW_ENCOURAGEMENT",
          payload: { content: action.content, duration: action.duration },
        };

      case "advance_ayah":
        return {
          type: "LESSON_STATE",
          currentPara: action.nextPara,
          currentAyah: action.nextAyah,
          phase: "recitation",
        };

      case "end_session":
        return {
          type: "SESSION_END",
          reason: action.reason,
          summary: {},
        };

      default:
        return null;
    }
  }

  /**
   * Drain all pending actions.
   */
  drainActions(): AgentAction[] {
    const actions = [...this.pendingActions];
    this.pendingActions = [];
    return actions;
  }
}

/**
 * OpenAI function tool definitions for the Qari agent.
 * These allow the agent to trigger lesson actions.
 */
export const agentTools = [
  {
    type: "function" as const,
    function: {
      name: "advance_ayah",
      description:
        "Call this when the student has correctly recited the current ayah and should move to the next one.",
      parameters: {
        type: "object",
        properties: {
          next_para: { type: "number", description: "The para number to advance to" },
          next_ayah: { type: "number", description: "The ayah sequence number to advance to" },
        },
        required: ["next_para", "next_ayah"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "record_mistake",
      description:
        "Call this when the student makes a pronunciation or recitation mistake.",
      parameters: {
        type: "object",
        properties: {
          expected: { type: "string", description: "What the correct recitation should be" },
          received: { type: "string", description: "What the student actually said" },
          mistake_type: {
            type: "string",
            enum: ["pronunciation", "omission", "addition", "order"],
            description: "Type of mistake",
          },
        },
        required: ["expected", "received", "mistake_type"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "give_encouragement",
      description:
        "Call this to show an encouragement popup on the student's screen.",
      parameters: {
        type: "object",
        properties: {
          message: { type: "string", description: "The encouragement message to display" },
        },
        required: ["message"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "navigate_to_para",
      description:
        "Call this when the lesson needs to navigate to a different Quran para.",
      parameters: {
        type: "object",
        properties: {
          para_id: { type: "number", description: "The para number to navigate to (1-30)" },
        },
        required: ["para_id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "end_lesson",
      description:
        "Call this when the lesson should end (time is up or lesson is complete).",
      parameters: {
        type: "object",
        properties: {
          reason: {
            type: "string",
            enum: ["completed", "time_up"],
            description: "Reason for ending",
          },
        },
        required: ["reason"],
      },
    },
  },
];
