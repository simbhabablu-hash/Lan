import React, { useState, useEffect, useRef } from "react";
import {
  PhoneOff,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Sparkles,
  Smartphone,
  Radio,
  Sliders,
  X,
  MessageSquare,
  Key,
  Camera,
  CameraOff,
  RotateCw,
  Eye
} from "lucide-react";
import { ThemePreset } from "../services/themeService";
import { SpeakerSettings, getSpeakerSettings, toggleSpeakerphone, saveSpeakerSettings } from "../services/speakerService";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  appState: "idle" | "listening" | "processing" | "speaking";
  theme: ThemePreset;
  isMuted: boolean;
  onToggleMute: () => void;
  isMicActive: boolean;
  onToggleMic: () => void;
  onOpenGeminiKey: () => void;
  onOpenSpeakerModal: () => void;
  onOpenVisionHUD?: () => void;
  lastMessage?: string;
  voiceEngine?: "live" | "conversational";
}

export default function PhoneCallView({
  isOpen,
  onClose,
  appState,
  theme,
  isMuted,
  onToggleMute,
  isMicActive,
  onToggleMic,
  onOpenGeminiKey,
  onOpenSpeakerModal,
  onOpenVisionHUD,
  lastMessage,
  voiceEngine = "conversational",
}: Props) {
  const [speakerSettings, setSpeakerSettings] = useState<SpeakerSettings>(() => getSpeakerSettings());
  const [callSeconds, setCallSeconds] = useState(0);
  const [isVideoCall, setIsVideoCall] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startVideo = async (mode: "user" | "environment") => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setIsVideoCall(true);
    } catch (e) {
      console.warn("PhoneCallView video start error:", e);
      setIsVideoCall(false);
    }
  };

  const stopVideo = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsVideoCall(false);
  };

  const toggleVideo = () => {
    if (isVideoCall) {
      stopVideo();
    } else {
      startVideo(facingMode);
    }
  };

  const flipCamera = () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    if (isVideoCall) {
      startVideo(next);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setCallSeconds(0);
      stopVideo();
      return;
    }

    const interval = setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);

    const handleSpeakerUpdate = () => {
      setSpeakerSettings(getSpeakerSettings());
    };
    window.addEventListener("zoya-speaker-changed", handleSpeakerUpdate);

    return () => {
      clearInterval(interval);
      window.removeEventListener("zoya-speaker-changed", handleSpeakerUpdate);
      stopVideo();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const handleToggleSpeaker = () => {
    toggleSpeakerphone();
    setSpeakerSettings(getSpeakerSettings());
  };

  const stateText =
    appState === "speaking"
      ? "Zoya bol rahi hai..."
      : appState === "listening"
      ? "Sun rahi hoon..."
      : appState === "processing"
      ? "Soch rahi hoon..."
      : "Connected";

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-950 text-white p-6 sm:p-10 select-none animate-fade-in">
      {/* Background radial atmosphere */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          background: `radial-gradient(circle at 50% 35%, ${theme.primaryHex}, transparent 70%)`
        }}
      />

      {/* Top Header Bar */}
      <div className="relative z-10 flex items-center justify-between w-full max-w-md mx-auto">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-mono text-white/70 uppercase tracking-wider">
            {speakerSettings.loudspeakerEnabled ? "🔊 Speakerphone" : "📱 Phone Mode"}
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/60 border border-white/10 font-mono">
            {voiceEngine === "live" ? "⚡ Live" : "🎙️ Conversational"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenGeminiKey}
            className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs text-white/80 flex items-center gap-1 font-medium transition-colors"
            title="Gemini API Key"
          >
            <Key size={12} className="text-violet-400" />
            <span>Key</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 transition-colors"
            title="Minimize call view"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Center Avatar / Live Camera Video & Status */}
      <div className="relative z-10 flex flex-col items-center justify-center space-y-5 my-auto max-w-md mx-auto w-full text-center">
        {isVideoCall ? (
          <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-3xl overflow-hidden border-2 border-cyan-400/60 shadow-2xl shadow-cyan-500/20 bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
            />
            {/* Overlay Camera Controls */}
            <div className="absolute top-3 right-3 flex items-center gap-1 z-20">
              <button
                type="button"
                onClick={flipCamera}
                className="p-2 rounded-full bg-black/60 text-white/90 hover:text-white border border-white/20 backdrop-blur-md active:scale-95 transition-all"
                title="Flip Camera"
              >
                <RotateCw size={15} />
              </button>
            </div>
            <div className="absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/60 border border-white/15 text-[10px] font-mono text-cyan-300 flex items-center gap-1.5 backdrop-blur-md">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              <span>{facingMode === "user" ? "Front Camera" : "Rear Camera"}</span>
            </div>
          </div>
        ) : (
          /* Animated Avatar Glow */
          <div className="relative flex items-center justify-center">
            {appState === "speaking" && (
              <div
                className="absolute -inset-6 rounded-full opacity-60 animate-ping pointer-events-none"
                style={{ backgroundColor: theme.primaryHex }}
              />
            )}
            {appState === "listening" && (
              <div className="absolute -inset-4 rounded-full opacity-40 animate-pulse bg-cyan-400 pointer-events-none" />
            )}

            <div
              className="w-36 h-36 sm:w-44 sm:h-44 rounded-full p-1 bg-gradient-to-tr from-violet-500 via-pink-500 to-cyan-400 shadow-2xl flex items-center justify-center relative overflow-hidden"
            >
              <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center border-4 border-black/40">
                <span className="text-5xl sm:text-6xl font-black bg-gradient-to-r from-pink-400 via-purple-300 to-cyan-300 bg-clip-text text-transparent">
                  Z
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Name & Call State */}
        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-wide">Zoya AI</h1>
            {isVideoCall && (
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] font-mono font-semibold uppercase">
                Video Call
              </span>
            )}
          </div>
          <div className="text-sm font-semibold text-cyan-300 flex items-center justify-center gap-2">
            <span>{stateText}</span>
          </div>
          <div className="text-xs font-mono text-white/50">{formatTimer(callSeconds)}</div>
        </div>

        {/* Live Subtitle / Transcript Pill */}
        {lastMessage && (
          <div className="px-4 py-2.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 max-w-xs sm:max-w-sm text-xs text-white/90 shadow-lg leading-relaxed">
            "{lastMessage}"
          </div>
        )}
      </div>

      {/* Bottom Phone Action Buttons Matrix */}
      <div className="relative z-10 w-full max-w-md mx-auto space-y-4">
        <div className="grid grid-cols-4 gap-2.5 sm:gap-3 text-center">
          {/* 1. Camera / Video Mode */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={toggleVideo}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center border transition-all active:scale-95 shadow-lg ${
                isVideoCall
                  ? "bg-purple-600 text-white border-purple-400 shadow-purple-600/30"
                  : "bg-white/10 text-white border-white/20 hover:bg-white/20"
              }`}
              title={isVideoCall ? "Turn Video Off" : "Turn Video On"}
            >
              {isVideoCall ? <Camera size={22} className="text-white" /> : <CameraOff size={22} className="text-white/60" />}
            </button>
            <span className="text-[10px] sm:text-[11px] font-medium text-white/80">
              {isVideoCall ? "Video ON" : "Camera"}
            </span>
          </div>

          {/* 2. Speakerphone Toggle */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={handleToggleSpeaker}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center border transition-all active:scale-95 shadow-lg ${
                speakerSettings.loudspeakerEnabled
                  ? "bg-emerald-500 text-black border-emerald-400 shadow-emerald-500/20"
                  : "bg-white/10 text-white border-white/20 hover:bg-white/20"
              }`}
            >
              <Volume2 size={22} />
            </button>
            <span className="text-[10px] sm:text-[11px] font-medium text-white/80">
              {speakerSettings.loudspeakerEnabled ? "Speaker ON" : "Speaker"}
            </span>
          </div>

          {/* 3. Microphone Mute / Unmute */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={onToggleMic}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center border transition-all active:scale-95 shadow-lg ${
                isMicActive
                  ? "bg-cyan-500 text-black border-cyan-400 shadow-cyan-500/20"
                  : "bg-white/10 text-white border-white/20 hover:bg-white/20"
              }`}
            >
              {isMicActive ? <Mic size={22} /> : <MicOff size={22} />}
            </button>
            <span className="text-[10px] sm:text-[11px] font-medium text-white/80">
              {isMicActive ? "Mute" : "Unmute"}
            </span>
          </div>

          {/* 4. Speaker Boost / Vision HUD */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={onOpenSpeakerModal}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white/10 text-white border border-white/20 hover:bg-white/20 flex items-center justify-center transition-all active:scale-95 shadow-lg"
              title="Speaker Audio Boost & Settings"
            >
              <Sliders size={20} className="text-amber-300" />
            </button>
            <span className="text-[10px] sm:text-[11px] font-medium text-white/80">
              {Math.round(speakerSettings.volumeBoost * 100)}% Boost
            </span>
          </div>
        </div>

        {/* End Call / Return Button */}
        <div className="flex items-center justify-center pt-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-4 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xl shadow-rose-600/30 transition-all active:scale-98"
          >
            <PhoneOff size={18} />
            <span>Call End Karein (Return to Dashboard)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
