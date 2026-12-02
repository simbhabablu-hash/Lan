import React from 'react';
import { motion } from 'motion/react';
import { MicOff, ExternalLink, MessageSquare, RotateCcw, X } from 'lucide-react';

interface Props {
  onClose: () => void;
  onSwitchToTextMode?: () => void;
  onRetry?: () => void;
}

export default function PermissionModal({ onClose, onSwitchToTextMode, onRetry }: Props) {
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const handleOpenNewTab = () => {
    window.open(window.location.href, '_blank');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md bg-[#111] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col items-center text-center relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 via-rose-500 to-purple-500" />
        
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-white/40 hover:text-white/80 rounded-full hover:bg-white/10 transition-colors"
          aria-label="Close"
        >
          <X size={18} />
        </button>

        <div className="w-16 h-16 rounded-full bg-rose-500/20 border border-rose-500/30 flex items-center justify-center mb-5">
          <MicOff size={30} className="text-rose-400" />
        </div>
        
        <h2 className="text-xl sm:text-2xl font-serif font-medium text-white mb-2">Microphone Access Needed</h2>
        <p className="text-white/60 text-xs sm:text-sm mb-5 leading-relaxed">
          {isInIframe 
            ? "Your browser or iframe preview is currently blocking microphone access. You can open Zoya in a dedicated tab or switch directly to text chat mode."
            : "Microphone permission is required for voice input. You can allow it in your browser settings or chat using text."}
        </p>
        
        <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 text-left w-full mb-6">
          <p className="text-xs text-white/80 font-medium mb-1.5">Quick Fix Instructions:</p>
          <ol className="text-[11px] sm:text-xs text-white/60 list-decimal pl-4 space-y-1.5 leading-normal">
            <li>Look at the URL bar at the top and tap the <strong>lock 🔒</strong> or <strong>site settings ⚙️</strong> icon.</li>
            <li>Set <strong>Microphone</strong> to <strong>Allow</strong>.</li>
            <li>Tap "Try Again" or refresh the page.</li>
          </ol>
        </div>
        
        <div className="flex flex-col w-full gap-2.5">
          {isInIframe && (
            <button 
              onClick={handleOpenNewTab}
              className="w-full py-3 px-4 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-medium text-xs sm:text-sm rounded-xl hover:from-purple-500 hover:to-indigo-500 transition-all flex items-center justify-center gap-2 shadow-lg shadow-purple-900/30"
            >
              <ExternalLink size={16} />
              Open in New Window (Full Mic Access)
            </button>
          )}

          {onSwitchToTextMode && (
            <button 
              onClick={onSwitchToTextMode}
              className="w-full py-3 px-4 bg-white/10 border border-white/15 text-white font-medium text-xs sm:text-sm rounded-xl hover:bg-white/15 transition-all flex items-center justify-center gap-2"
            >
              <MessageSquare size={16} className="text-emerald-400" />
              Continue in Text Mode (Type & Hear Voice)
            </button>
          )}

          {onRetry && (
            <button 
              onClick={onRetry}
              className="w-full py-2.5 px-4 bg-white text-black font-medium text-xs sm:text-sm rounded-xl hover:bg-gray-200 transition-colors flex items-center justify-center gap-2"
            >
              <RotateCcw size={15} />
              Try Microphone Again
            </button>
          )}

          <button 
            onClick={onClose}
            className="w-full py-2 px-4 text-white/50 text-xs hover:text-white/80 transition-colors"
          >
            Dismiss
          </button>
        </div>
      </motion.div>
    </div>
  );
}
