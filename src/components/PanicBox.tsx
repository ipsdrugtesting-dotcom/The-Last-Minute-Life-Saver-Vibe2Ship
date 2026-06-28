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
  "My major college essay is due tomorrow morning and I haven't even chosen a topic. I'm totally overwhelmed and paralyzed.",
  "I have a big presentation in 3 hours. The slide deck is messy, the demo has bugs, and I'm stressing out in my room.",
  "I have 5 different exams and homework submissions all piled up for Friday, and I keep staring at the screen and doing nothing."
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

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-whiteboard">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
          <BrainCircuit className="h-6 w-6" />
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">The Panic Box</h2>
          <p className="text-xs text-slate-500">Unload your messy thoughts, raw deadlines, or unorganized assignments.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {/* Preset suggestions */}
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Feeling stuck? Try a preset:</span>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setText(preset)}
                className="text-left text-xs text-slate-600 bg-whiteboard hover:bg-slate-100 border border-slate-100/70 hover:border-slate-200 rounded-xl px-3 py-1.5 transition-all truncate max-w-full"
                title={preset}
              >
                Preset {idx + 1}: {preset.substring(0, 45)}...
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
            placeholder="E.g., 'I have this chemistry lab due in 6 hours and I haven't started. The instructions are confusing, I'm stressed, and I keep scrolling social media instead of starting...'"
            className="w-full min-h-36 rounded-xl border border-slate-200 bg-whiteboard/40 p-4 pb-12 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-50 transition-all resize-y"
          />
          
          {/* Voice input button inside the textarea */}
          {speechSupported && (
            <button
              type="button"
              onClick={toggleListening}
              className={`absolute bottom-3 left-3 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                isListening
                  ? "bg-rose-500 hover:bg-rose-600 text-white animate-pulse shadow-md shadow-rose-200"
                  : "bg-whiteboard hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200/80"
              }`}
              title={isListening ? "Stop voice listening" : "Transcribe voice in real-time"}
            >
              {isListening ? (
                <>
                  <MicOff className="h-3.5 w-3.5 animate-bounce" />
                  <span>Stop Voice ({text.length > 0 ? "Listening..." : "Speak now"})</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Voice Dictate</span>
                </>
              )}
            </button>
          )}

          <div className="absolute bottom-3 right-3 text-[10px] font-mono text-slate-400">
            {text.length} characters
          </div>
        </div>

        {/* File Attachment Dropzone & Preview */}
        <div 
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative rounded-xl border border-dashed p-4 text-center transition-all ${
            isDragging 
              ? "border-indigo-500 bg-indigo-50/50" 
              : "border-slate-200 bg-white hover:border-slate-300"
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
              <div className="rounded-full bg-slate-50 p-2 text-slate-500 hover:text-indigo-600 transition-colors">
                <Paperclip className="h-4 w-4" />
              </div>
              <p className="text-xs font-semibold text-slate-600">
                Attach reference document <span className="text-indigo-600 font-bold hover:underline">or drag it here</span>
              </p>
              <p className="text-[10px] text-slate-400">
                Supports assignment sheets, rubrics, or schedules (PDF, PNG, JPEG)
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-lg p-2.5 text-left">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600 shrink-0">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 truncate" title={attachedFile.name}>
                    {attachedFile.name}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {(attachedFile.file.size / 1024).toFixed(1)} KB • {attachedFile.file.type.split("/")[1].toUpperCase()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                title="Remove file"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Coaching Tone Picker */}
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Choose your Coach's personality:</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {TONES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTone(t.id)}
                className={`flex flex-col items-start rounded-xl border p-3 transition-all ${
                  selectedTone === t.id
                    ? "border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-500"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 text-sm">
                  <span>{t.emoji}</span>
                  <span>{t.label}</span>
                </div>
                <span className="mt-1 text-[11px] text-slate-500 leading-normal text-left">{t.description}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading || !text.trim()}
          className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 px-4 font-semibold text-sm shadow-sm transition-all ${
            isLoading || !text.trim()
              ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-100"
              : "bg-indigo-600 hover:bg-indigo-700 text-white hover:shadow-md hover:shadow-indigo-100 cursor-pointer active:scale-[0.98]"
          }`}
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              <span>Coaching algorithms working...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>De-Panic & Break It Down</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};
