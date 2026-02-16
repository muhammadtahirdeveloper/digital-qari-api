import OpenAI from "openai";
import { config } from "../config.js";
import { buildPersonaConfig, assembleSystemPrompt } from "./persona-builder.js";
import { buildStudentContext, buildProgressUpdate } from "./context-injector.js";
import { voiceBehaviour } from "./voice-behaviour.js";
import { ResponseInterceptor, agentTools } from "./response-interceptor.js";
import type { LessonContext } from "../types/lesson.types.js";
import type { AgentSession, AgentAction } from "../types/agent.types.js";
import type { ServerMessage } from "../types/ws.types.js";
import { childLogger } from "../utils/logger.js";

const log = childLogger("agent-runtime");

const openai = new OpenAI({ apiKey: config.OPENAI_API_KEY });

/**
 * AgentRuntime manages the OpenAI session for a single teaching session.
 *
 * It supports two modes:
 * 1. Realtime API (preferred): Bidirectional audio streaming
 * 2. Fallback: Chat Completions + Whisper STT + TTS
 *
 * For MVP, we implement the fallback mode which is simpler and cheaper.
 */
export class AgentRuntime {
  private interceptor: ResponseInterceptor;
  private session: AgentSession;
  private conversationHistory: Array<{ role: "system" | "user" | "assistant"; content: string }> = [];

  constructor(
    private lessonContext: LessonContext,
    private onMessage: (msg: ServerMessage) => void
  ) {
    this.interceptor = new ResponseInterceptor();
    this.session = {
      sessionId: lessonContext.sessionId,
      studentId: lessonContext.studentId,
      systemPrompt: "",
      lessonContext,
      isActive: false,
      createdAt: new Date(),
    };
  }

  /**
   * Initialize the agent session — build prompt, prepare conversation.
   */
  async initialize(): Promise<void> {
    const personaConfig = buildPersonaConfig(this.lessonContext.lessonType);

    // Inject student context
    personaConfig.studentContext = await buildStudentContext(
      this.lessonContext.studentId,
      this.lessonContext
    );

    const systemPrompt = assembleSystemPrompt(personaConfig);
    this.session.systemPrompt = systemPrompt;
    this.session.isActive = true;

    // Initialize conversation
    this.conversationHistory = [{ role: "system", content: systemPrompt }];

    log.info(
      { sessionId: this.session.sessionId, promptLength: systemPrompt.length },
      "Agent runtime initialized"
    );
  }

  /**
   * Process transcribed student speech and get the teacher's response.
   * This is the fallback mode using Chat Completions.
   */
  async processStudentSpeech(transcribedText: string): Promise<{
    text: string;
    audio?: Buffer;
    actions: AgentAction[];
  }> {
    // Add student message
    this.conversationHistory.push({ role: "user", content: transcribedText });

    const fallbackConfig = voiceBehaviour.getFallbackConfig();

    try {
      // Get text response from GPT-4o with tool calls
      const response = await openai.chat.completions.create({
        model: fallbackConfig.chat.model,
        messages: this.conversationHistory,
        tools: agentTools,
        tool_choice: "auto",
        temperature: fallbackConfig.chat.temperature,
        max_tokens: fallbackConfig.chat.max_tokens,
      });

      const message = response.choices[0]?.message;
      if (!message) {
        throw new Error("No response from OpenAI");
      }

      let actions: AgentAction[] = [];

      // Process tool calls
      if (message.tool_calls && message.tool_calls.length > 0) {
        for (const toolCall of message.tool_calls) {
          const args = JSON.parse(toolCall.function.arguments);
          const toolActions = this.interceptor.processToolCall(toolCall.function.name, args);
          actions.push(...toolActions);

          // Send UI commands immediately
          for (const action of toolActions) {
            const wsMsg = this.interceptor.actionToMessage(action);
            if (wsMsg) {
              this.onMessage(wsMsg);
            }
          }
        }

        // If there were tool calls but no text content, make another call for the spoken response
        if (!message.content) {
          // Add tool results to conversation
          this.conversationHistory.push({
            role: "assistant",
            content: actions.map((a) => `[Action: ${a.type}]`).join(", "),
          });

          const followUp = await openai.chat.completions.create({
            model: fallbackConfig.chat.model,
            messages: this.conversationHistory,
            temperature: fallbackConfig.chat.temperature,
            max_tokens: fallbackConfig.chat.max_tokens,
          });

          const followUpText = followUp.choices[0]?.message?.content ?? "";
          this.conversationHistory.push({ role: "assistant", content: followUpText });

          // Generate TTS
          const audio = await this.textToSpeech(followUpText);

          return { text: followUpText, audio, actions };
        }
      }

      const responseText = message.content ?? "";
      this.conversationHistory.push({ role: "assistant", content: responseText });

      // Generate TTS
      const audio = await this.textToSpeech(responseText);

      return { text: responseText, audio, actions };
    } catch (error) {
      log.error({ error, sessionId: this.session.sessionId }, "Agent processing error");
      throw error;
    }
  }

  /**
   * Transcribe audio using Whisper.
   */
  async transcribeAudio(audioBuffer: Buffer): Promise<string> {
    const fallbackConfig = voiceBehaviour.getFallbackConfig();

    try {
      const file = new File([audioBuffer], "audio.webm", { type: "audio/webm" });
      const transcription = await openai.audio.transcriptions.create({
        model: fallbackConfig.stt.model,
        file,
        language: fallbackConfig.stt.language,
      });

      return transcription.text;
    } catch (error) {
      log.error({ error }, "Transcription error");
      return "";
    }
  }

  /**
   * Generate speech from text using TTS.
   */
  private async textToSpeech(text: string): Promise<Buffer> {
    if (!text.trim()) return Buffer.alloc(0);

    const fallbackConfig = voiceBehaviour.getFallbackConfig();

    try {
      const response = await openai.audio.speech.create({
        model: fallbackConfig.tts.model,
        voice: fallbackConfig.tts.voice,
        input: text,
        speed: fallbackConfig.tts.speed,
        response_format: fallbackConfig.tts.response_format,
      });

      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (error) {
      log.error({ error }, "TTS error");
      return Buffer.alloc(0);
    }
  }

  /**
   * Inject a mid-session context update (e.g., new ayah, time warning).
   */
  async injectContextUpdate(para: number, ayah: number, timeInstruction: string): Promise<void> {
    const update = await buildProgressUpdate(para, ayah, timeInstruction);
    this.conversationHistory.push({ role: "system", content: update });
    log.debug({ sessionId: this.session.sessionId }, "Context update injected");
  }

  /**
   * Request the agent to generate a closing message.
   */
  async generateClosing(): Promise<{ text: string; audio?: Buffer }> {
    this.conversationHistory.push({
      role: "system",
      content: "[TIME IS UP] Say your closing dua and salam now. Summarize briefly what was covered.",
    });

    const result = await this.processStudentSpeech("[Session ending — teacher should wrap up]");
    return { text: result.text, audio: result.audio };
  }

  /**
   * Shut down the agent session gracefully.
   */
  async shutdown(): Promise<void> {
    this.session.isActive = false;
    this.conversationHistory = [];
    log.info({ sessionId: this.session.sessionId }, "Agent runtime shut down");
  }

  /**
   * Get the current conversation length (for monitoring).
   */
  getConversationLength(): number {
    return this.conversationHistory.length;
  }
}
