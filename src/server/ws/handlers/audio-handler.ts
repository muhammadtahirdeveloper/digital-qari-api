import type { AgentRuntime } from "../../../agent/agent-runtime.js";
import type { LessonEngine } from "../../../services/lesson-engine.js";
import type { FailureHandler } from "../../../services/failure-handler.js";
import type { WsEmitter } from "../emitter.js";
import { childLogger } from "../../../utils/logger.js";

const log = childLogger("audio-handler");

// Minimum audio chunk size to process (avoid tiny fragments)
const MIN_CHUNK_SIZE = 1024; // 1KB

/**
 * Handle inbound audio chunks from the student.
 *
 * Flow:
 * 1. Accumulate audio chunks into a buffer
 * 2. When silence is detected (or buffer is large enough), transcribe
 * 3. Pass transcription to the agent runtime
 * 4. Send agent response (audio + text) back to the client
 */
export class AudioHandler {
  private audioBuffer: Buffer[] = [];
  private isProcessing = false;
  private lastChunkTime = Date.now();

  constructor(
    private agentRuntime: AgentRuntime,
    private lessonEngine: LessonEngine,
    private failureHandler: FailureHandler,
    private emitter: WsEmitter
  ) {}

  /**
   * Handle an incoming audio chunk (binary data from WebSocket).
   */
  async handleChunk(data: Buffer): Promise<void> {
    this.failureHandler.onAudioReceived();
    this.lastChunkTime = Date.now();
    this.audioBuffer.push(data);

    // Don't process while already processing
    if (this.isProcessing) return;

    // Accumulate until we have enough data
    const totalSize = this.audioBuffer.reduce((sum, b) => sum + b.length, 0);
    if (totalSize < MIN_CHUNK_SIZE) return;

    await this.processBuffer();
  }

  /**
   * Force-process whatever is in the buffer (e.g., on silence detection).
   */
  async flush(): Promise<void> {
    if (this.audioBuffer.length > 0 && !this.isProcessing) {
      await this.processBuffer();
    }
  }

  private async processBuffer(): Promise<void> {
    if (this.audioBuffer.length === 0) return;

    this.isProcessing = true;
    const buffer = Buffer.concat(this.audioBuffer);
    this.audioBuffer = [];

    try {
      // 1. Transcribe
      const transcription = await this.agentRuntime.transcribeAudio(buffer);

      if (!transcription.trim()) {
        const action = await this.failureHandler.onRecognitionFailure();
        if (action === "retry") {
          // The failure handler already sent an error message
        }
        this.isProcessing = false;
        return;
      }

      this.failureHandler.onRecognitionSuccess();

      // 2. Notify client that we're processing
      this.emitter.send({ type: "SPEAKING_STATE", speaking: true });

      // 3. Get agent response
      const response = await this.agentRuntime.processStudentSpeech(transcription);

      // 4. Send text caption
      this.emitter.sendTeacherText(response.text, true);

      // 5. Send audio response
      if (response.audio && response.audio.length > 0) {
        this.emitter.sendAudio(response.audio);
      }

      // 6. Process any lesson actions
      for (const action of response.actions) {
        if (action.type === "advance_ayah") {
          // Update lesson engine state
          log.info(
            { nextPara: action.nextPara, nextAyah: action.nextAyah },
            "Ayah advanced by agent"
          );
        }
      }

      this.emitter.send({ type: "SPEAKING_STATE", speaking: false });
    } catch (error) {
      log.error({ error }, "Error processing audio buffer");
      this.emitter.sendError(
        "PROCESSING_ERROR",
        "Sorry, there was a brief issue. Please continue.",
        true
      );
    } finally {
      this.isProcessing = false;
    }
  }
}
