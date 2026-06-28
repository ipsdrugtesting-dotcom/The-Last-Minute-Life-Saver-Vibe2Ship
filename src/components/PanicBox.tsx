import React, { useState, useEffect, useRef } from "react";
import { Sparkles, Loader2, BrainCircuit, Mic, MicOff, Paperclip, X, FileText } from "lucide-react";

interface PanicBoxProps {
  onAnalyze: (
    text: string,
    tone: string,
    file?: { data: string; mimeType: string; name: string } | null
  ) => Promise<void>;
  isLoading: boolean;
}

const TONES = [
  { id: "tough", label: "Tough Love", description: "Direct, assertive & wakes you up", emoji: "👊" },
  { id: "gentle", label: "Gentle Zen", description: "Empathetic, reassuring & calming", emoji: "🌸" },
  { id: "friend", label: "Direct Bestie", description: "No BS, funny & highly realistic", emoji: "💬" }
];

const PRESETS = [
  { label: "Forgot anniversary", text: "I forgot my anniversary and it's today. I have zero gifts, no reservations, and we get off work in 3 hours." },
  { label: "2hr deadline", text: "I have a major deadline in 2 hours. I haven't started, my workspace is a mess, and I am currently stuck scrolling on my phone." },
  { label: "Speech tomorrow", text: "I need to give an important speech tomorrow morning to 50 people. My slides are empty, my voice is shaky, and I am terrified." },
  { label: "Surprise guests", text: "Surprise guests are arriving in exactly 1 hour. My kitchen is filthy, there's dirty laundry on the sofa, and I have nothing prepared to host them." }
];

export const PanicBox: React.FC<PanicBoxProps> = ({ onAnalyze, isLoading }) => {
  const [text, setText] = useState("");
  const [selectedTone, setSelectedTone] = useState("tough");
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const recognitionRef = useRef<any>(null);

  // File Attachment States
  const [attachedFile, setAttachedFile] = useState<{
    file: File;
    data: string; // Base64 encoding
    mimeType: string;
    name: string;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechSupported(false);
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  const toggleListening = () => {
    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsListening(false);
    } else {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) return;

      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        recognition.onstart = () => {
          setIsListening(true);
        };

        recognition.onerror = (event: any) => {
          console.error("Speech recognition error:", event.error);
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognition.onresult = (event: any) => {
          let transcript = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
              transcript += event.results[i][0].transcript;
            }
          }
          if (transcript) {
            setText((prev) => {
              const trimmed = prev.trim();
              return trimmed ? `${trimmed} ${transcript.trim()}` : transcript.trim();
            });
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch (err) {
        console.error("Failed to start speech recognition:", err);
        setIsListening(false);
      }
    }
  };

  const processFile = (file: File) => {
    const validTypes = ["image/png", "image/jpeg", "image/jpg", "application/pdf"];
    if (!validTypes.includes(file.type)) {
      alert("Only PNG, JPEG, and PDF files are accepted!");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64Data = (reader.result as string).split(",")[1];
      setAttachedFile({
        file,
        data: base64Data,
        mimeType: file.type,
        name: file.name
      });
    };
    reader.onerror = (err) => {
      console.error("Error reading file:", err);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || isLoading) return;
    
    // Stop listening if submitting
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }

    onAnalyze(
      text, 
      selectedTone, 
      attachedFile ? { data: attachedFile.data, mimeType: attachedFile.mimeType, name: attachedFile.name } : null
    ).then(() => {
      setText("");
      setAttachedFile(null);
    });
  };

  // Glow effect on mouse move
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [hovering, setHovering] = useState(false);
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
  };

  return (
    <div 
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      style={{
        background: hovering
          ? `radial-gradient(circle 300px at ${coords.x}px ${coords.y}px, rgba(255, 77, 0, 0.04), #141414 70%)`
          : "#141414"
      }}
      className="rounded-2xl border border-border p-6 shadow-2xl transition-all duration-300 relative overflow-hidden"
    >
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-accent/10 p-2.5 text-accent">
          <BrainCircuit className="h-6 w-6 animate-pulse" />
        </div>
        <div>
          <h2 className="font-display text-base font-extrabold text-fg tracking-tight">The Panic Box</h2>
          <p className="text-xs text-muted">Unload your messy thoughts, raw deadlines, or unorganized assignments.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {/* Preset suggestions */}
        <div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-muted">Feeling stuck? Try a quick scenario:</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setText(preset.text)}
                className="text-left text-[11px] font-mono text-muted hover:text-fg bg-surface hover:bg-accent-glow/20 border border-border hover:border-accent rounded-lg px-2.5 py-1.5 transition-all truncate max-w-full cursor-pointer"
                title={preset.text}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Text Area */}
        <div className="relative">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={isLoading}
            placeholder="What went wrong? E.g., 'I have a major deadline in 2 hours and haven't started. I'm totally panicked...'"
            className="w-full min-h-36 rounded-xl border border-border bg-surface/50 p-4 pb-12 text-sm text-fg placeholder-muted/60 focus:border-accent focus:bg-surface focus:outline-none focus:ring-1 focus:ring-accent/30 disabled:opacity-50 transition-all resize-y"
          />
          
          {/* Voice input button inside the textarea */}
          {speechSupported && (
            <button
              type="button"
              onClick={toggleListening}
              className={`absolute bottom-3 left-3 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                isListening
                  ? "bg-accent hover:bg-accent/90 text-bg animate-pulse shadow-lg shadow-accent/20"
                  : "bg-surface hover:bg-border text-muted hover:text-fg border border-border"
              }`}
              title={isListening ? "Stop voice listening" : "Transcribe voice in real-time"}
            >
              {isListening ? (
                <>
                  <MicOff className="h-3.5 w-3.5 animate-bounce text-bg" />
                  <span className="text-bg">Listening...</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Voice Dictate</span>
                </>
              )}
            </button>
          )}

          <div className="absolute bottom-3 right-3 text-[10px] font-mono text-muted">
            {text.length} / 2000
          </div>
        </div>

        {/* File Attachment Dropzone & Preview */}
        <div 
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative rounded-xl border border-dashed p-4 text-center transition-all ${
            isDragging 
              ? "border-accent bg-accent/5" 
              : "border-border bg-surface/30 hover:border-accent/40"
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
            className="hidden"
          />

          {!attachedFile ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-1.5 cursor-pointer py-1"
            >
              <div className="rounded-full bg-surface p-2 text-muted hover:text-accent transition-colors">
                <Paperclip className="h-4 w-4" />
              </div>
              <p className="text-xs font-semibold text-fg/90">
                Attach reference document <span className="text-accent font-bold hover:underline">or drag here</span>
              </p>
              <p className="text-[10px] text-muted">
                Supports rubrics, instructions, or schedules (PDF, PNG, JPEG)
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between bg-surface border border-border rounded-lg p-2.5 text-left">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="rounded-lg bg-accent/10 p-2 text-accent shrink-0">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-fg truncate" title={attachedFile.name}>
                    {attachedFile.name}
                  </p>
                  <p className="text-[10px] text-muted font-mono">
                    {(attachedFile.file.size / 1024).toFixed(1)} KB • {attachedFile.file.type.split("/")[1].toUpperCase()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="rounded-lg p-1.5 text-muted hover:text-accent hover:bg-accent/5 transition-colors shrink-0 cursor-pointer"
                title="Remove file"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Coaching Tone Picker */}
        <div className="space-y-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-muted">Select Rescue Specialist Tone:</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {TONES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTone(t.id)}
                className={`flex flex-col items-start rounded-xl border p-3 transition-all cursor-pointer ${
                  selectedTone === t.id
                    ? "border-accent bg-accent-glow/10 ring-1 ring-accent"
                    : "border-border bg-surface/40 hover:border-border/80"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-fg text-xs">
                  <span>{t.emoji}</span>
                  <span>{t.label}</span>
                </div>
                <span className="mt-1 text-[10px] text-muted leading-normal text-left">{t.description}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading || !text.trim()}
          className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 px-4 font-bold text-sm transition-all cursor-pointer ${
            isLoading || !text.trim()
              ? "bg-surface text-muted/50 cursor-not-allowed border border-border"
              : "bg-accent hover:bg-accent/90 text-bg hover:shadow-[0_4px_24px_rgba(255,77,0,0.35)] active:scale-[0.98]"
          }`}
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-bg" />
              <span>Coaching algorithms working...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Rescue Me</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};
