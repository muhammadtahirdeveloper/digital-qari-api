/**
 * Voice behaviour configuration from voice-agent-behaviour.md.
 *
 * These settings control how the agent's voice sounds and
 * how turn-taking works during a live session.
 */

export const voiceBehaviour = {
  /**
   * OpenAI voice model settings.
   */
  voice: {
    model: "gpt-4o-audio-preview" as const,
    voice: "alloy" as const, // Warm, calm voice
    speed: 0.95, // Slightly slower than default for clarity
    responseFormat: "pcm16" as const,
  },

  /**
   * Turn-taking configuration.
   */
  turnTaking: {
    // How long to wait after student stops speaking before responding (ms)
    silenceBeforeResponse: 1500,

    // Maximum silence before prompting the student (ms)
    maxSilenceBeforePrompt: 10_000,

    // Minimum pause between teacher utterances (ms)
    minPauseBetweenUtterances: 500,
  },

  /**
   * Get OpenAI Realtime API session configuration.
   */
  getRealtimeConfig() {
    return {
      model: "gpt-4o-realtime-preview",
      voice: "alloy",
      instructions: "", // Filled by persona builder
      input_audio_transcription: {
        model: "whisper-1",
      },
      turn_detection: {
        type: "server_vad" as const,
        threshold: 0.5,
        prefix_padding_ms: 300,
        silence_duration_ms: this.turnTaking.silenceBeforeResponse,
      },
    };
  },

  /**
   * Get Chat Completions + TTS fallback configuration.
   * Used when Realtime API is not available.
   */
  getFallbackConfig() {
    return {
      chat: {
        model: "gpt-4o",
        temperature: 0.7,
        max_tokens: 300,
      },
      tts: {
        model: "tts-1",
        voice: "alloy" as const,
        speed: 0.95,
        response_format: "opus" as const,
      },
      stt: {
        model: "whisper-1",
        language: "ur", // Urdu
      },
    };
  },
};
