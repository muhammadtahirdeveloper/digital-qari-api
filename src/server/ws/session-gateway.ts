import type { FastifyInstance, FastifyRequest } from "fastify";
import type { WebSocket, RawData } from "ws";
import type { ClientMessage } from "../../types/ws.types.js";
import { sessionManager } from "../../services/session-manager.js";
import { studentStateService } from "../../services/student-state-service.js";
import { AgentRuntime } from "../../agent/agent-runtime.js";
import { LessonEngine } from "../../services/lesson-engine.js";
import { TimeEnforcer } from "../../services/time-enforcer.js";
import { FailureHandler } from "../../services/failure-handler.js";
import { WsEmitter } from "./emitter.js";
import { AudioHandler } from "./handlers/audio-handler.js";
import { UIEventHandler } from "./handlers/ui-event-handler.js";
import { ControlHandler } from "./handlers/control-handler.js";
import { childLogger } from "../../utils/logger.js";

const log = childLogger("session-gateway");

export async function sessionGateway(app: FastifyInstance) {
  app.get("/ws/session", { websocket: true }, async (socket: WebSocket, request: FastifyRequest) => {
    const sessionId = (request.query as Record<string, string>).sessionId;

    if (!sessionId) {
      socket.close(4000, "Missing sessionId");
      return;
    }

    // Validate session exists and is active
    const activeSession = sessionManager.getActiveSession(sessionId);
    if (!activeSession) {
      socket.close(4001, "Invalid or inactive session");
      return;
    }

    log.info({ sessionId, studentId: activeSession.studentId }, "WebSocket connected");

    // ─── Initialize Components ───────────────────────

    const emitter = new WsEmitter(socket);

    // Build lesson context
    const studentState = await studentStateService.getState(activeSession.studentId);
    const lessonContext = {
      sessionId,
      studentId: activeSession.studentId,
      lessonType: activeSession.lessonType,
      currentPara: activeSession.currentPara,
      currentAyah: activeSession.currentAyah,
      namazSection: activeSession.namazSection,
      startTime: activeSession.startTime,
      endTime: activeSession.endTime,
      remainingSeconds: Math.floor((activeSession.endTime.getTime() - Date.now()) / 1000),
      mistakesThisSession: [],
      ayahsCompletedThisSession: 0,
      studentWeakAreas: studentState.weakAreas,
      studentMistakePatterns: studentState.mistakePatterns,
    };

    // Agent runtime
    const agentRuntime = new AgentRuntime(lessonContext, (msg) => emitter.send(msg));
    await agentRuntime.initialize();

    // Lesson engine
    const lessonEngine = new LessonEngine(lessonContext);

    // Time enforcer
    const timeEnforcer = new TimeEnforcer(sessionId, activeSession.endTime, (msg) => {
      emitter.send(msg);

      // If session ended due to time, trigger cleanup
      if (msg.type === "SESSION_END") {
        handleSessionEnd("time_up");
      }
    });
    timeEnforcer.start();

    // Failure handler
    const failureHandler = new FailureHandler(sessionId, (msg) => emitter.send(msg));

    // Sub-handlers
    const audioHandler = new AudioHandler(agentRuntime, lessonEngine, failureHandler, emitter);
    const uiEventHandler = new UIEventHandler(sessionId, agentRuntime, emitter);
    const controlHandler = new ControlHandler(sessionId, agentRuntime, emitter);

    // Silence check interval
    const silenceInterval = setInterval(() => failureHandler.checkSilence(), 5000);

    // ─── Notify Client ───────────────────────────────

    emitter.send({
      type: "SESSION_READY",
      sessionId,
      lessonType: activeSession.lessonType,
    });

    // ─── Message Router ──────────────────────────────

    socket.on("message", async (rawData: RawData, isBinary: boolean) => {
      try {
        // Binary data = audio chunk
        if (isBinary) {
          const buffer = Buffer.isBuffer(rawData) ? rawData : Buffer.from(rawData as ArrayBuffer);
          await audioHandler.handleChunk(buffer);
          return;
        }

        // Text data = JSON message
        const message: ClientMessage = JSON.parse(rawData.toString());

        switch (message.type) {
          case "AUDIO_CHUNK": {
            // Base64-encoded audio
            const buffer = Buffer.from(message.data, "base64");
            await audioHandler.handleChunk(buffer);
            break;
          }

          case "UI_EVENT":
            await uiEventHandler.handleEvent(message.event, message.payload);
            break;

          case "CONTROL":
            await controlHandler.handleAction(message.action);
            break;

          case "REPORT_ISSUE":
            await failureHandler.handleReportedIssue(message.issueType);
            break;

          default:
            log.warn({ message }, "Unknown message type");
        }
      } catch (error) {
        log.error({ error, sessionId }, "Error handling WebSocket message");
        emitter.sendError("INTERNAL_ERROR", "An error occurred processing your message", true);
      }
    });

    // ─── Disconnect Handler ──────────────────────────

    socket.on("close", () => {
      log.info({ sessionId }, "WebSocket disconnected");
      cleanup();
      sessionManager.recordDisconnection(sessionId);
    });

    socket.on("error", (error: Error) => {
      log.error({ error, sessionId }, "WebSocket error");
      cleanup();
    });

    // ─── Cleanup ─────────────────────────────────────

    async function handleSessionEnd(reason: string) {
      try {
        await agentRuntime.shutdown();
        await sessionManager.endSession(sessionId, reason);
      } catch (error) {
        log.error({ error, sessionId }, "Error ending session");
      }
      cleanup();
    }

    function cleanup() {
      timeEnforcer.stop();
      clearInterval(silenceInterval);
    }
  });
}
