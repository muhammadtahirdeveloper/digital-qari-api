import type { WebSocket } from "ws";
import type { ServerMessage } from "../../types/ws.types.js";
import { childLogger } from "../../utils/logger.js";

const log = childLogger("ws-emitter");

/**
 * Type-safe WebSocket message emitter.
 */
export class WsEmitter {
  constructor(private socket: WebSocket) {}

  /**
   * Send a JSON message to the client.
   */
  send(message: ServerMessage): void {
    if (this.socket.readyState !== this.socket.OPEN) {
      log.warn("Attempted to send message on closed socket");
      return;
    }
    this.socket.send(JSON.stringify(message));
  }

  /**
   * Send binary audio data to the client.
   */
  sendAudio(data: Buffer): void {
    if (this.socket.readyState !== this.socket.OPEN) {
      log.warn("Attempted to send audio on closed socket");
      return;
    }
    this.socket.send(data);
  }

  /**
   * Send teacher text (for captions).
   */
  sendTeacherText(text: string, isFinal: boolean): void {
    this.send({ type: "TEACHER_TEXT", text, isFinal });
  }

  /**
   * Send a lesson state update.
   */
  sendLessonState(para: number, ayah: number, phase: string): void {
    this.send({
      type: "LESSON_STATE",
      currentPara: para,
      currentAyah: ayah,
      phase: phase as ServerMessage extends { type: "LESSON_STATE" } ? ServerMessage["phase"] : never,
    } as ServerMessage);
  }

  /**
   * Send an error message.
   */
  sendError(code: string, message: string, recoverable: boolean): void {
    this.send({ type: "ERROR", code, message, recoverable });
  }

  /**
   * Check if socket is still connected.
   */
  isOpen(): boolean {
    return this.socket.readyState === this.socket.OPEN;
  }
}
