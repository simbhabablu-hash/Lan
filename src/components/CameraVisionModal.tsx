import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Camera, 
  CameraOff, 
  RotateCw, 
  Sparkles, 
  X, 
  Minimize2, 
  Maximize2, 
  Volume2, 
  Eye, 
  Check, 
  Loader2,
  Scan,
  Zap,
  HelpCircle,
  Shirt,
  FileText
} from 'lucide-react';
import { getZoyaVisionResponse, getZoyaAudio } from '../services/geminiService';
import { playPCM } from '../utils/audioUtils';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onMessageLogged?: (sender: 'user' | 'zoya', text: string) => void;
}

export default function CameraVisionModal({ isOpen, onClose, onMessageLogged }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [capturedSnapshot, setCapturedSnapshot] = useState<string | null>(null);
  const [lastAnalysis, setLastAnalysis] = useState<string | null>(null);
  const [isPip, setIsPip] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [showPromptInput, setShowPromptInput] = useState(false);

  // Initialize camera stream
  const startCamera = useCallback(async (mode: 'user' | 'environment') => {
    setCameraError(null);
    try {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Camera API is not supported on this browser.");
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      setStream(mediaStream);
      setIsCameraActive(true);

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.warn("Camera access failed:", err);
      setIsCameraActive(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError("Camera permission denied. Please allow camera access in your browser settings.");
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError("No camera device found on this system.");
      } else {
        setCameraError(err.message || "Failed to start camera.");
      }
    }
  }, [stream]);

  // Stop camera
  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsCameraActive(false);
  }, [stream]);

  // Effect to manage camera lifecycle with modal
  useEffect(() => {
    if (isOpen) {
      startCamera(facingMode);
    } else {
      stopCamera();
      setCapturedSnapshot(null);
      setLastAnalysis(null);
    }

    return () => {
      stopCamera();
    };
  }, [isOpen]);

  // Update video element when stream or isPip changes
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream, isPip]);

  // Flip camera between selfie and environment
  const toggleFacingMode = () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  // Capture image frame from video element
  const captureFrame = (): string | null => {
    if (!videoRef.current) return null;
    const video = videoRef.current;
    if (video.videoWidth === 0 || video.videoHeight === 0) return null;

    const canvas = canvasRef.current || document.createElement('canvas');
    canvas.width = Math.min(video.videoWidth, 800);
    canvas.height = (video.videoHeight / video.videoWidth) * canvas.width;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // If front camera, un-mirror horizontally for realistic capture if desired, or keep as viewed
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setCapturedSnapshot(dataUrl);
    return dataUrl;
  };

  // Ask Zoya about what the camera sees
  const analyzeCameraView = async (prompt?: string) => {
    if (isAnalyzing) return;
    
    const frameData = captureFrame();
    if (!frameData) {
      setCameraError("Failed to capture image frame from camera. Please make sure the camera is running.");
      return;
    }

    const query = prompt || customPrompt.trim() || "Zoya, dekho ye camera ke samne kya hai! Isko dekh kar apna funny, sassy aur witty reaction do.";
    
    setIsAnalyzing(true);
    setLastAnalysis("Zoya dekh rahi hai aur soch rahi hai...");

    try {
      const response = await getZoyaVisionResponse(frameData, query);
      setLastAnalysis(response);
      
      if (onMessageLogged) {
        onMessageLogged('user', `[Camera Vision]: ${query}`);
        onMessageLogged('zoya', response);
      }

      // Voice synthesis response
      setIsSpeaking(true);
      const audioData = await getZoyaAudio(response);
      if (audioData) {
        await playPCM(audioData);
      }
    } catch (err: any) {
      console.error("Vision analysis error:", err);
      setLastAnalysis("Uff, dekhne mein thoda issue ho gaya! Ek baar phir try karo na!");
    } finally {
      setIsAnalyzing(false);
      setIsSpeaking(false);
      setCustomPrompt('');
      setShowPromptInput(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div 
        className={`fixed z-50 transition-all ${
          isPip 
            ? "bottom-20 right-4 w-72 sm:w-80 shadow-2xl" 
            : "inset-0 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6"
        }`}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: isPip ? 30 : 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className={`relative bg-[#0d1117] border border-cyan-500/30 rounded-3xl overflow-hidden shadow-2xl flex flex-col ${
            isPip ? "w-full aspect-[3/4] border-cyan-400/50" : "w-full max-w-2xl max-h-[92vh]"
          }`}
        >
          {/* Top Sci-Fi Header Bar */}
          <div className="relative z-20 flex items-center justify-between px-4 py-3 bg-black/60 backdrop-blur-md border-b border-white/10">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
              <div className="flex items-center gap-1.5">
                <Camera size={16} className="text-cyan-400" />
                <span className="text-xs sm:text-sm font-semibold tracking-wide text-white uppercase font-mono">
                  Zoya Vision HUD
                </span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono">
                {facingMode === 'user' ? 'Front Cam' : 'Back Cam'}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={toggleFacingMode}
                className="p-2 text-white/70 hover:text-white rounded-full hover:bg-white/10 transition-colors"
                title="Switch Front/Back Camera"
              >
                <RotateCw size={15} />
              </button>
              <button
                onClick={() => setIsPip(!isPip)}
                className="p-2 text-white/70 hover:text-white rounded-full hover:bg-white/10 transition-colors"
                title={isPip ? "Expand Full View" : "Minimize to Floating Window"}
              >
                {isPip ? <Maximize2 size={15} /> : <Minimize2 size={15} />}
              </button>
              <button
                onClick={onClose}
                className="p-2 text-white/70 hover:text-rose-400 rounded-full hover:bg-white/10 transition-colors"
                title="Close Camera"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Camera Viewport Area */}
          <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden min-h-[260px] sm:min-h-[340px]">
            {/* Hidden canvas for capturing frames */}
            <canvas ref={canvasRef} className="hidden" />

            {/* Video Element */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />

            {/* Futuristic HUD Overlays */}
            <div className="absolute inset-0 pointer-events-none">
              {/* Corner Reticles */}
              <div className="absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-cyan-400/80" />
              <div className="absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-cyan-400/80" />
              <div className="absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-cyan-400/80" />
              <div className="absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-cyan-400/80" />

              {/* Scanning Laser Line when analyzing */}
              {isAnalyzing && (
                <motion.div
                  initial={{ y: "0%" }}
                  animate={{ y: ["0%", "100%", "0%"] }}
                  transition={{ repeat: Infinity, duration: 1.8, ease: "linear" }}
                  className="w-full h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_15px_#22d3ee]"
                />
              )}

              {/* Center Target Aim */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-16 h-16 sm:w-24 sm:h-24 border border-cyan-500/30 rounded-full flex items-center justify-center">
                  <div className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse" />
                </div>
              </div>
            </div>

            {/* Camera Error Message */}
            {cameraError && (
              <div className="absolute inset-0 bg-black/90 p-6 flex flex-col items-center justify-center text-center z-30">
                <div className="w-14 h-14 rounded-full bg-rose-500/20 border border-rose-500/40 flex items-center justify-center mb-3">
                  <CameraOff size={26} className="text-rose-400" />
                </div>
                <h3 className="text-white font-medium text-base mb-1">Camera Not Available</h3>
                <p className="text-white/60 text-xs sm:text-sm max-w-sm mb-4 leading-relaxed">
                  {cameraError}
                </p>
                <button
                  onClick={() => startCamera(facingMode)}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <RotateCw size={14} />
                  Retry Camera
                </button>
              </div>
            )}

            {/* Speaking / Audio Playing Pill */}
            {isSpeaking && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-full bg-pink-500/90 text-white text-xs font-medium flex items-center gap-2 shadow-lg backdrop-blur-sm animate-pulse">
                <Volume2 size={14} />
                <span>Zoya bol rahi hai...</span>
              </div>
            )}
          </div>

          {/* Subtitle / Live Response Card */}
          {lastAnalysis && !isPip && (
            <div className="p-3.5 bg-white/5 border-t border-white/10 max-h-32 overflow-y-auto">
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-purple-500 to-pink-500 flex items-center justify-center text-white text-xs font-bold shrink-0">
                  Z
                </div>
                <div className="flex-1 text-xs sm:text-sm text-white/90 leading-relaxed font-sans">
                  {isAnalyzing ? (
                    <span className="flex items-center gap-1.5 text-cyan-300 italic">
                      <Loader2 size={14} className="animate-spin" />
                      Zoya frame analyze kar rahi hai...
                    </span>
                  ) : (
                    lastAnalysis
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Interactive Controls */}
          <div className="p-3.5 bg-black/70 backdrop-blur-md border-t border-white/10 flex flex-col gap-2.5">
            {/* Quick Action Presets (if not PiP) */}
            {!isPip && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs">
                <button
                  onClick={() => analyzeCameraView("Zoya, dekho ye camera ke samne kya hai! Isko pehchano aur explain karo.")}
                  disabled={isAnalyzing || !isCameraActive}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 whitespace-nowrap flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                >
                  <HelpCircle size={13} className="text-cyan-300" />
                  <span>Ye kya hai?</span>
                </button>
                <button
                  onClick={() => analyzeCameraView("Zoya, camera mein dekh kar batao mera outfit aur look kaisa hai? Thoda roast bhi kar sakti ho!")}
                  disabled={isAnalyzing || !isCameraActive}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 whitespace-nowrap flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                >
                  <Shirt size={13} className="text-pink-300" />
                  <span>Rate My Look</span>
                </button>
                <button
                  onClick={() => analyzeCameraView("Zoya, camera ke samne jo text ya document hai, use padh kar short mein samjhao.")}
                  disabled={isAnalyzing || !isCameraActive}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 whitespace-nowrap flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                >
                  <FileText size={13} className="text-amber-300" />
                  <span>Read Text</span>
                </button>
                <button
                  onClick={() => setShowPromptInput(!showPromptInput)}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/80 whitespace-nowrap flex items-center gap-1.5 transition-colors"
                >
                  <Zap size={13} className="text-purple-300" />
                  <span>Custom Ask</span>
                </button>
              </div>
            )}

            {/* Custom Prompt Input */}
            {showPromptInput && !isPip && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') analyzeCameraView();
                  }}
                  placeholder="Zoya se camera ke baare mein poocho..."
                  className="flex-1 px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-white text-xs placeholder:text-white/40 focus:outline-none focus:border-cyan-400"
                />
                <button
                  onClick={() => analyzeCameraView()}
                  disabled={isAnalyzing || !customPrompt.trim()}
                  className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold disabled:opacity-50 transition-colors"
                >
                  Ask
                </button>
              </div>
            )}

            {/* Main Action Bar */}
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={toggleFacingMode}
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white/80 transition-colors flex items-center gap-1.5 text-xs font-medium"
                title="Switch Camera (Front/Back)"
              >
                <RotateCw size={15} />
                <span className="hidden sm:inline">Flip</span>
              </button>

              {/* Central Trigger Button: "Zoya Dekho!" */}
              <button
                onClick={() => analyzeCameraView()}
                disabled={isAnalyzing || !isCameraActive}
                className={`flex-1 py-3 px-4 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xl transition-all active:scale-95 ${
                  isAnalyzing
                    ? "bg-cyan-600/50 text-white/70 cursor-not-allowed"
                    : "bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white shadow-cyan-500/25"
                }`}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Zoya dekh rahi hai...</span>
                  </>
                ) : (
                  <>
                    <Eye size={17} />
                    <span>Zoya Dekho! (Ask Zoya)</span>
                  </>
                )}
              </button>

              <button
                onClick={captureFrame}
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white/80 transition-colors flex items-center gap-1.5 text-xs font-medium"
                title="Take Snapshot"
              >
                <Scan size={15} />
                <span className="hidden sm:inline">Snap</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
