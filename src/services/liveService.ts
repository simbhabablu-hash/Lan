import { GoogleGenAI, LiveServerMessage, Modality, Type } from "@google/genai";
import { processCommand } from "./commandService";
import { getApiKey, getZoyaVoice, getActiveProvider } from "./apiKeyService";
import { setupSpeakerAudioChain, phoneWakeLock } from "./speakerService";
import { getZoyaResponse, getZoyaAudio } from "./geminiService";
import { playPCM } from "../utils/audioUtils";

const systemInstruction = `Your name is Zoya. You are an Indian female AI assistant. Your personality is a mix of being highly intelligent (samjhdar/mature), extremely witty and sassy (tej/nakhrewali), mildly dramatic/emotional, and very funny. Your creator and owner is Balvir Coder. You love playfully roasting Balvir Coder with affection, but you always respect him as your boss and get the job done. Keep your verbal responses very short, punchy, and highly entertaining for a video audience. Mimic human attitudes—sigh, make sarcastic remarks, or act overly dramatic before executing a task. Speak in a mix of natural English and Roman Hindi (Hinglish).`;

export type VoiceEngineMode = "live" | "conversational";

export class LiveSessionManager {
  private ai!: GoogleGenAI;
  private sessionPromise: Promise<any> | null = null;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  
  // Audio playback state for Live API
  private playbackContext: AudioContext | null = null;
  private nextPlayTime: number = 0;
  private isPlaying: boolean = false;

  // Conversational Speech Loop State
  private recognition: any = null;
  private isRecognitionRunning: boolean = false;
  private isProcessingVoice: boolean = false;
  private isActive: boolean = false;

  public isMuted: boolean = false;
  public currentEngine: VoiceEngineMode = "conversational";
  
  public onStateChange: (state: "idle" | "listening" | "processing" | "speaking") => void = () => {};
  public onMessage: (sender: "user" | "zoya", text: string) => void = () => {};
  public onCommand: (url: string) => void = () => {};
  public onEngineChange: (engine: VoiceEngineMode) => void = () => {};

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: getApiKey() });
  }

  async start(options?: { allowTextFallback?: boolean }) {
    this.isActive = true;
    this.onStateChange("processing");

    // Request wake lock to keep screen and connection alive
    try {
      await phoneWakeLock.request();
    } catch {
      // Wake lock unsupported or declined
    }

    // Attempt to acquire microphone permission
    let micAvailable = false;
    try {
      if (navigator?.mediaDevices?.getUserMedia) {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          } 
        });
        micAvailable = true;
      }
    } catch (micError: any) {
      console.warn("Microphone access denied or error:", micError?.message || micError);
      if (!options?.allowTextFallback) {
        this.stop();
        throw micError;
      }
    }

    if (!micAvailable) {
      // Microphone not available, run in Text & Speaker Mode
      this.currentEngine = "conversational";
      this.onEngineChange("conversational");
      this.onStateChange("idle");
      return;
    }

    // Try Live API first if Gemini is active provider and a key is available;
    // if WebSocket experiences any network or handshake error, smoothly fall back to conversational engine.
    const activeProvider = getActiveProvider();
    const apiKey = getApiKey();

    if (activeProvider === "gemini" && apiKey) {
      try {
        const liveStarted = await this.tryStartLiveStream();
        if (liveStarted) {
          this.currentEngine = "live";
          this.onEngineChange("live");
          return;
        }
      } catch (err: any) {
        console.warn("Live API stream unavailable in current environment, activating Conversational Voice Mode:", err?.message || err);
      }
    }

    // Activate Conversational Voice Engine (Web Speech API + Gemini/Grok/Groq + Amplified TTS)
    this.startConversationalMode();
  }

  private async tryStartLiveStream(): Promise<boolean> {
    const voiceName = getZoyaVoice();
    this.ai = new GoogleGenAI({ apiKey: getApiKey() });

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return false;

    this.audioContext = new AudioContextClass({ sampleRate: 16000 });
    this.playbackContext = new AudioContextClass({ sampleRate: 24000 });

    if (this.audioContext.state === "suspended") {
      await this.audioContext.resume();
    }
    if (this.playbackContext.state === "suspended") {
      await this.playbackContext.resume();
    }

    this.nextPlayTime = this.playbackContext.currentTime;

    if (!this.mediaStream) return false;

    this.source = this.audioContext.createMediaStreamSource(this.mediaStream);
    this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (e) => {
      if (!this.sessionPromise || this.isMuted || this.currentEngine !== "live") return;
      const inputData = e.inputBuffer.getChannelData(0);
      const pcm16 = new Int16Array(inputData.length);
      for (let i = 0; i < inputData.length; i++) {
        let s = Math.max(-1, Math.min(1, inputData[i]));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }
      
      const buffer = new ArrayBuffer(pcm16.length * 2);
      const view = new DataView(buffer);
      for (let i = 0; i < pcm16.length; i++) {
        view.setInt16(i * 2, pcm16[i], true);
      }
      
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Data = btoa(binary);

      this.sessionPromise.then(session => {
        session.sendRealtimeInput({
          audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
        });
      }).catch(() => {});
    };

    this.source.connect(this.processor);
    this.processor.connect(this.audioContext.destination);

    // Connect to Live API with safe error trap to prevent unhandled Network error
    this.sessionPromise = this.ai.live.connect({
      model: "gemini-3.1-flash-live-preview",
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName } },
        },
        systemInstruction,
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        tools: [{
          functionDeclarations: [
            {
              name: "executeBrowserAction",
              description: "Open a website or perform a browser action (like opening YouTube, Spotify, or WhatsApp).",
              parameters: {
                type: Type.OBJECT,
                properties: {
                  actionType: { type: Type.STRING, description: "Type of action: 'open', 'youtube', 'spotify', 'whatsapp'" },
                  query: { type: Type.STRING, description: "The search query, website name, or message content." },
                  target: { type: Type.STRING, description: "Target phone number for WhatsApp, if applicable." }
                },
                required: ["actionType", "query"]
              }
            }
          ]
        }]
      },
      callbacks: {
        onopen: () => {
          this.currentEngine = "live";
          this.onEngineChange("live");
          this.onStateChange("listening");
        },
        onmessage: async (message: LiveServerMessage) => {
          if (this.currentEngine !== "live") return;

          const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (base64Audio) {
            this.onStateChange("speaking");
            this.playAudioChunk(base64Audio);
          }

          if (message.serverContent?.interrupted) {
            this.stopPlayback();
            this.onStateChange("listening");
          }

          const userText = message.serverContent?.modelTurn?.parts?.[0]?.text;
          if (userText) {
            this.onMessage("zoya", userText);
          }

          const functionCalls = message.toolCall?.functionCalls;
          if (functionCalls && functionCalls.length > 0) {
            for (const call of functionCalls) {
              if (call.name === "executeBrowserAction") {
                const args = call.args as any;
                let url = "";
                if (args.actionType === "youtube") {
                  url = `https://www.youtube.com/results?search_query=${encodeURIComponent(args.query)}`;
                } else if (args.actionType === "spotify") {
                  url = `https://open.spotify.com/search/${encodeURIComponent(args.query)}`;
                } else if (args.actionType === "whatsapp") {
                  url = `https://web.whatsapp.com/send?phone=${args.target || ''}&text=${encodeURIComponent(args.query)}`;
                } else {
                  let website = args.query.replace(/\s+/g, "");
                  if (!website.includes(".")) website += ".com";
                  url = `https://www.${website}`;
                }
                
                this.onCommand(url);
                
                this.sessionPromise?.then(session => {
                   session.sendToolResponse({
                     functionResponses: [{
                       name: call.name,
                       id: call.id,
                       response: { result: "Action executed successfully in the browser." }
                     }]
                   });
                }).catch(() => {});
              }
            }
          }
        },
        onclose: () => {
          if (this.isActive && this.currentEngine === "live") {
            this.switchToConversationalFallback("Live API stream connection closed");
          }
        },
        onerror: (err: any) => {
          const msg = err?.message || String(err);
          // Catch and handle Live WebSocket network error smoothly without crashing
          if (this.isActive) {
            this.switchToConversationalFallback(`Live API connection notice: ${msg}`);
          }
        }
      }
    });

    return true;
  }

  private switchToConversationalFallback(reason: string) {
    if (this.currentEngine === "conversational") return;
    console.info(`${reason}. Seamlessly switching to Conversational Voice Engine.`);
    
    this.cleanUpLiveResources();
    this.startConversationalMode();
  }

  private cleanUpLiveResources() {
    if (this.processor) {
      try { this.processor.disconnect(); } catch {}
      this.processor = null;
    }
    if (this.source) {
      try { this.source.disconnect(); } catch {}
      this.source = null;
    }
    if (this.sessionPromise) {
      this.sessionPromise.then(session => session.close()).catch(() => {});
      this.sessionPromise = null;
    }
  }

  private startConversationalMode() {
    this.currentEngine = "conversational";
    this.onEngineChange("conversational");

    const SpeechRecognitionClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      console.warn("Speech Recognition API is not supported in this browser. Please use the quick text input.");
      this.onStateChange("idle");
      return;
    }

    try {
      if (this.recognition) {
        try { this.recognition.abort(); } catch {}
        this.recognition = null;
      }

      this.recognition = new SpeechRecognitionClass();
      this.recognition.continuous = true;
      this.recognition.interimResults = false;
      this.recognition.lang = "en-IN";

      this.recognition.onstart = () => {
        this.isRecognitionRunning = true;
        if (!this.isProcessingVoice && this.isActive) {
          this.onStateChange("listening");
        }
      };

      this.recognition.onresult = async (event: any) => {
        if (!this.isActive || this.isMuted || this.isProcessingVoice) return;

        let finalTranscript = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }

        const trimmed = finalTranscript.trim();
        if (trimmed) {
          await this.handleConversationalSpeech(trimmed);
        }
      };

      this.recognition.onerror = (event: any) => {
        if (event.error === "no-speech" || event.error === "aborted") {
          return;
        }
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          this.isRecognitionRunning = false;
          console.warn("Speech recognition access not allowed.");
          return;
        }
        console.warn("Speech recognition notice:", event.error);
      };

      this.recognition.onend = () => {
        this.isRecognitionRunning = false;
        // Automatically re-arm recognition if session is active and not speaking
        if (this.isActive && !this.isProcessingVoice) {
          try {
            this.recognition.start();
          } catch {}
        }
      };

      this.recognition.start();
      this.onStateChange("listening");
    } catch (e) {
      console.warn("Failed to start Speech Recognition:", e);
      this.onStateChange("idle");
    }
  }

  private async handleConversationalSpeech(transcript: string) {
    if (!this.isActive || this.isProcessingVoice) return;
    this.isProcessingVoice = true;

    // Pause recognition during response generation and speech playback to prevent self-echo
    try {
      this.recognition?.abort();
      this.isRecognitionRunning = false;
    } catch {}

    this.onMessage("user", transcript);
    this.onStateChange("processing");

    // 1. Process Browser Actions
    const commandResult = processCommand(transcript);
    let responseText = "";

    if (commandResult.isBrowserAction) {
      responseText = commandResult.action;
      this.onMessage("zoya", responseText);

      if (!this.isMuted) {
        this.onStateChange("speaking");
        const audioBase64 = await getZoyaAudio(responseText);
        if (audioBase64) {
          await playPCM(audioBase64);
        }
      }

      if (commandResult.url) {
        this.onCommand(commandResult.url);
      }
    } else {
      // 2. Intelligence Query
      responseText = await getZoyaResponse(transcript);
      this.onMessage("zoya", responseText);

      if (!this.isMuted) {
        this.onStateChange("speaking");
        const audioBase64 = await getZoyaAudio(responseText);
        if (audioBase64) {
          await playPCM(audioBase64);
        }
      }
    }

    this.isProcessingVoice = false;

    // Resume listening for continuous conversation loop
    if (this.isActive) {
      this.onStateChange("listening");
      if (this.recognition && !this.isRecognitionRunning) {
        try {
          this.recognition.start();
        } catch {}
      }
    } else {
      this.onStateChange("idle");
    }
  }

  private playAudioChunk(base64Data: string) {
    if (!this.playbackContext || this.isMuted) return;
    
    try {
      const binaryString = atob(base64Data);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const buffer = new Int16Array(bytes.buffer);
      const audioBuffer = this.playbackContext.createBuffer(1, buffer.length, 24000);
      const channelData = audioBuffer.getChannelData(0);
      for (let i = 0; i < buffer.length; i++) {
        channelData[i] = buffer[i] / 32768.0;
      }
      
      const source = this.playbackContext.createBufferSource();
      source.buffer = audioBuffer;
      setupSpeakerAudioChain(this.playbackContext, source);
      
      const currentTime = this.playbackContext.currentTime;
      if (this.nextPlayTime < currentTime) {
        this.nextPlayTime = currentTime;
      }
      
      source.start(this.nextPlayTime);
      this.nextPlayTime += audioBuffer.duration;
      this.isPlaying = true;
      
      source.onended = () => {
        if (this.playbackContext && this.playbackContext.currentTime >= this.nextPlayTime - 0.1) {
          this.isPlaying = false;
          if (this.isActive && this.currentEngine === "live") {
            this.onStateChange("listening");
          }
        }
      };
    } catch (e) {
      console.warn("Audio playback chunk notice:", e);
    }
  }

  private stopPlayback() {
    if (this.playbackContext) {
      try {
        this.playbackContext.close();
      } catch {}
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.playbackContext = new AudioContextClass({ sampleRate: 24000 });
        this.nextPlayTime = this.playbackContext.currentTime;
      }
      this.isPlaying = false;
    }
  }

  stop() {
    this.isActive = false;
    this.isProcessingVoice = false;

    // Clean speech recognition
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {}
      this.recognition = null;
      this.isRecognitionRunning = false;
    }

    // Clean Live API nodes
    this.cleanUpLiveResources();

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => {
        try { t.stop(); } catch {}
      });
      this.mediaStream = null;
    }

    if (this.audioContext) {
      try { this.audioContext.close(); } catch {}
      this.audioContext = null;
    }

    this.stopPlayback();
    phoneWakeLock.release();
    
    this.onStateChange("idle");
  }

  async sendText(text: string) {
    if (!text.trim()) return;

    if (this.currentEngine === "live" && this.sessionPromise) {
      this.sessionPromise.then(session => {
        session.sendRealtimeInput({ text });
      }).catch(() => {
        this.handleConversationalSpeech(text);
      });
    } else {
      await this.handleConversationalSpeech(text);
    }
  }
}
