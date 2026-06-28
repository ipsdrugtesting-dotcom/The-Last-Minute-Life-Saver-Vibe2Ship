import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Check, Trash2, Sparkles, CheckCircle, Calendar, Play, Pause, RotateCcw, Timer, Flame, Bell } from "lucide-react";
import { Task } from "../types";
import { logAnalyticsEvent } from "../lib/firebase";

interface TaskCardProps {
  task: Task;
  onToggleStep: (taskId: string, stepIndex: number) => void;
  onDelete: (taskId: string) => void;
  onToggleComplete: (taskId: string) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  onToggleStep,
  onDelete,
  onToggleComplete
}) => {
  const [showOriginal, setShowOriginal] = useState(false);

  // --- FOCUS MODE TIMER STATE ---
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [initialTime, setInitialTime] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [showToast, setShowToast] = useState(false);

  // Play a beautiful synthesized tone when finished
  const playChime = () => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      
      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        
        gain.gain.setValueAtTime(0.12, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.start(start);
        osc.stop(start + duration);
      };

      const now = ctx.currentTime;
      playTone(523.25, now, 0.4);       // C5
      playTone(659.25, now + 0.15, 0.4); // E5
      playTone(783.99, now + 0.3, 0.5);  // G5
    } catch (e) {
      console.warn("Could not play synthesized chime:", e);
    }
  };

  const handleTimerComplete = () => {
    playChime();
    setShowToast(true);
    setShowPrompt(true);
    // Auto-remove toast after 8 seconds
    setTimeout(() => {
      setShowToast(false);
    }, 8000);

    // Trigger Firebase Analytics event for Pomodoro completion
    logAnalyticsEvent("timer_completed", {
      task_id: task.id,
      duration_minutes: Math.round(initialTime / 60)
    });
  };

  useEffect(() => {
    let timer: any = null;
    if (timerRunning && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setTimerRunning(false);
            handleTimerComplete();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (timeLeft === 0) {
      setTimerRunning(false);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [timerRunning, timeLeft]);

  const toggleTimer = () => {
    setTimerRunning(!timerRunning);
  };

  const resetTimer = (seconds: number = 25 * 60) => {
    setTimerRunning(false);
    setTimeLeft(seconds);
    setInitialTime(seconds);
    setShowPrompt(false);
    setShowToast(false);
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(mins).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  // Find the first incomplete micro-step
  const firstUncompletedIndex = task.steps.findIndex((s) => !s.completed);
  const firstUncompletedStep = firstUncompletedIndex !== -1 ? task.steps[firstUncompletedIndex] : null;

  const handleCompleteFirstStep = () => {
    if (firstUncompletedIndex !== -1) {
      onToggleStep(task.id, firstUncompletedIndex);
      setShowPrompt(false);
    }
  };

  const completedSteps = task.steps.filter((s) => s.completed).length;
  const totalSteps = task.steps.length;
  const progressPercent = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  const formatToICSDate = (date: Date): string => {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    const hours = String(date.getUTCHours()).padStart(2, "0");
    const minutes = String(date.getUTCMinutes()).padStart(2, "0");
    const seconds = String(date.getUTCSeconds()).padStart(2, "0");
    return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
  };

  const handleScheduleICS = () => {
    const now = new Date();
    const startTime = new Date(now.getTime() + 15 * 60 * 1000); // 15 minutes from now
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 60 minutes after start time

    const startStr = formatToICSDate(startTime);
    const endStr = formatToICSDate(endTime);
    const stampStr = formatToICSDate(now);

    const stepsList = task.steps
      .map((s, idx) => `${idx + 1}. [${s.completed ? "X" : " "}] ${s.text}`)
      .join("\\n");

    const desc = `🎯 MICRO-STEPS TO CRUSH PROCRASTINATION:\\n${stepsList}\\n\\n👊 COACH MOTIVATION:\\n"${task.quote}"`;

    const summary = task.title.replace(/[,;]/g, "\\$&");

    const icsLines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//The Last-Minute Life Saver//NONSGML v1.0//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${task.id}-${now.getTime()}@lastminutelifesaver.app`,
      `DTSTAMP:${stampStr}`,
      `DTSTART:${startStr}`,
      `DTEND:${endStr}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${desc}`,
      "STATUS:CONFIRMED",
      "SEQUENCE:0",
      "BEGIN:VALARM",
      "TRIGGER:-PT5M",
      "ACTION:DISPLAY",
      "DESCRIPTION:Reminder to crush your micro-steps!",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ];

    const icsContent = icsLines.join("\r\n");
    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    
    const safeFilename = task.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    
    link.setAttribute("download", `schedule-${safeFilename || "task"}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Trigger Firebase Analytics event
    logAnalyticsEvent("calendar_exported", {
      task_id: task.id,
      priority: task.priority,
      steps_count: task.steps.length
    });
  };

  const priorityStyles = {
    High: {
      bg: "bg-accent/5",
      text: "text-accent",
      border: "border-accent/30",
      badge: "bg-accent/15 text-accent border border-accent/25 shadow-lg shadow-accent/5"
    },
    Medium: {
      bg: "bg-amber-500/5",
      text: "text-amber-400",
      border: "border-amber-500/30",
      badge: "bg-amber-500/15 text-amber-400 border border-amber-500/25"
    },
    Low: {
      bg: "bg-emerald-500/5",
      text: "text-emerald-400",
      border: "border-emerald-500/30",
      badge: "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25"
    }
  };

  const currentStyles = priorityStyles[task.priority] || priorityStyles.Medium;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.3 }}
      className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-card p-6 shadow-2xl transition-all duration-300 ${
        task.completed 
          ? "border-border bg-card/60 opacity-60" 
          : task.priority === "High"
          ? "border-accent/30 hover:border-accent/50 shadow-accent/5"
          : "border-border hover:border-border/80"
      }`}
    >
      {/* Urgency Indicator Ribbon */}
      <div
        className={`absolute top-0 left-0 right-0 h-1 ${
          task.completed
            ? "bg-muted/40"
            : task.priority === "High"
            ? "bg-accent animate-pulse"
            : task.priority === "Medium"
            ? "bg-amber-500"
            : "bg-emerald-500"
        }`}
      />

      <div>
        {/* Card Header Actions */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${currentStyles.badge}`}>
              {task.priority} Priority
            </span>
            {task.completed && (
              <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider">
                <CheckCircle className="h-3.5 w-3.5 text-emerald-400" /> Saved
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onToggleComplete(task.id)}
              className={`rounded-full p-1.5 transition-all cursor-pointer ${
                task.completed
                  ? "bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                  : "bg-surface text-muted hover:bg-border hover:text-fg"
              }`}
              title={task.completed ? "Mark as active" : "Mark as complete"}
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              onClick={() => onDelete(task.id)}
              className="rounded-full p-1.5 text-muted hover:bg-accent/10 hover:text-accent transition-all cursor-pointer"
              title="Delete task"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Task Title */}
        <h3
          className={`mt-4 font-display text-lg font-bold tracking-tight text-fg leading-snug ${
            task.completed ? "line-through text-muted" : ""
          }`}
        >
          {task.title}
        </h3>

        {/* Original panic logs */}
        {task.originalPanic && (
          <div className="mt-2.5">
            <button
              onClick={() => setShowOriginal(!showOriginal)}
              className="text-xs font-mono text-accent hover:underline transition-colors cursor-pointer"
            >
              {showOriginal ? "Hide raw dump ↩" : "Show original panic log ↪"}
            </button>
            {showOriginal && (
              <div className="mt-2 rounded-xl bg-surface p-3 font-mono text-[11px] leading-relaxed text-muted border border-border whitespace-pre-wrap max-h-28 overflow-y-auto">
                "{task.originalPanic}"
              </div>
            )}
          </div>
        )}

        {/* Progress Tracker bar */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-muted font-medium">
            <span className="font-mono text-[11px] uppercase tracking-wider">Actionable Milestones</span>
            <span className="font-mono text-accent font-bold bg-accent/10 px-2 py-0.5 rounded border border-accent/15">
              {progressPercent}% ({completedSteps}/{totalSteps})
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                task.completed ? "bg-emerald-500" : task.priority === "High" ? "bg-accent" : "bg-amber-500"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Action Steps */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-mono font-bold text-muted uppercase tracking-wider">Micro-Steps Plan</span>
            <button
              onClick={handleScheduleICS}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface hover:bg-border active:scale-95 px-3 py-1.5 text-xs font-bold text-fg/80 transition-all cursor-pointer hover:shadow-sm"
              title="Add this plan to your calendar"
            >
              <Calendar className="h-3.5 w-3.5 text-accent" />
              <span>Schedule It</span>
            </button>
          </div>
          <div className="space-y-2">
            {task.steps.map((step, index) => (
              <button
                key={index}
                onClick={() => onToggleStep(task.id, index)}
                className={`w-full text-left flex items-start gap-3 rounded-xl border p-3 transition-all cursor-pointer ${
                  step.completed
                    ? "border-border bg-surface/30 text-muted"
                    : "border-border bg-surface/60 hover:border-accent/40 hover:bg-surface"
                }`}
              >
                <div
                  className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-all ${
                    step.completed
                      ? "border-emerald-500 bg-emerald-500 text-bg"
                      : "border-border bg-surface group-hover:border-accent"
                  }`}
                >
                  {step.completed && <Check className="h-3 w-3 stroke-[3px] text-bg" />}
                </div>
                <span
                  className={`text-sm font-semibold leading-tight ${
                    step.completed ? "line-through text-muted" : "text-fg"
                  }`}
                >
                  {step.text}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* coaching advice */}
      {task.quote && (
        <div className="mt-6 rounded-xl border border-border bg-surface/40 p-3.5">
          <div className="flex gap-2">
            <Sparkles className="h-4 w-4 text-accent shrink-0 mt-0.5 animate-pulse" />
            <div className="text-xs leading-relaxed text-fg/80 italic font-medium">
              "{task.quote}"
            </div>
          </div>
        </div>
      )}

      {/* Interactive 25-minute 'Focus Mode' countdown timer */}
      <div className="mt-6 pt-5 border-t border-border">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <Timer className="h-4 w-4 text-muted" />
            <span className="text-[10px] font-mono font-bold text-muted uppercase tracking-wider">Focus Block Mode</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => resetTimer(25 * 60)}
              className={`text-[10px] font-mono font-bold px-2 py-1 rounded border transition-all cursor-pointer ${
                initialTime === 25 * 60 && !timerRunning && timeLeft === 25 * 60
                  ? "bg-accent/15 border-accent/30 text-accent"
                  : "bg-surface border-border text-muted hover:bg-border"
              }`}
            >
              25m Pomodoro
            </button>
            <button
              onClick={() => resetTimer(10)}
              className={`text-[10px] font-mono font-bold px-2 py-1 rounded border transition-all cursor-pointer ${
                initialTime === 10 && !timerRunning && timeLeft === 10
                  ? "bg-accent/15 border-accent/30 text-accent"
                  : "bg-surface border-border text-muted hover:bg-border"
              }`}
              title="Test completion chime & step prompt instantly (10 seconds)"
            >
              ⚡ 10s Test
            </button>
          </div>
        </div>

        {/* Timer main interface card */}
        <div className="rounded-xl border border-border bg-surface/30 p-4 transition-all duration-300">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="font-mono text-2xl font-black text-fg tabular-nums select-none tracking-tight">
                {formatTime(timeLeft)}
              </div>
              <div className="h-1 w-20 bg-border rounded-full overflow-hidden shrink-0">
                <div 
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${(timeLeft / initialTime) * 100}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={toggleTimer}
                disabled={task.completed || timeLeft === 0}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all border cursor-pointer ${
                  timerRunning
                    ? "bg-accent/10 border-accent/35 text-accent hover:bg-accent/20"
                    : "bg-accent border-accent text-bg hover:bg-accent/90 disabled:opacity-30 disabled:pointer-events-none"
                }`}
                title={timerRunning ? "Pause timer" : "Start timer"}
              >
                {timerRunning ? <Pause className="h-4 w-4 text-accent" /> : <Play className="h-4 w-4 fill-bg text-bg" />}
              </button>
              <button
                onClick={() => resetTimer(initialTime)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-muted hover:text-fg hover:bg-border cursor-pointer transition-colors"
                title="Reset timer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Toast / Prompt Overlay inside the block */}
          {showToast && (
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-2.5 text-emerald-400">
              <Bell className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0 animate-bounce" />
              <div className="text-xs">
                <p className="font-bold font-mono uppercase tracking-wider">⏰ Timer Finished!</p>
                <p className="text-emerald-400/80 text-[11px] mt-0.5">Subtle audio chime triggered. Maintain momentum!</p>
              </div>
            </div>
          )}

          {showPrompt && firstUncompletedStep && (
            <div className="mt-3 rounded-lg bg-accent/5 border border-accent/20 p-3 text-fg">
              <p className="text-xs font-bold font-mono uppercase tracking-wider text-accent flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-accent animate-pulse" />
                Momentum Booster Check
              </p>
              <p className="text-xs text-muted mt-1 leading-normal">
                Awesome work staying focused! Did you complete the first micro-step?
              </p>
              <div className="mt-2.5 bg-surface border border-border rounded-lg p-2.5 text-xs font-semibold text-fg/90">
                "{firstUncompletedStep.text}"
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  onClick={handleCompleteFirstStep}
                  className="rounded-lg bg-accent hover:bg-accent/90 text-bg px-3 py-1.5 text-xs font-bold shadow-md cursor-pointer transition-all active:scale-95"
                >
                  Yes, check it off!
                </button>
                <button
                  onClick={() => setShowPrompt(false)}
                  className="rounded-lg bg-surface hover:bg-border text-muted border border-border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
          
          {showPrompt && !firstUncompletedStep && (
            <div className="mt-3 rounded-lg bg-emerald-500/5 border border-emerald-500/25 p-3 text-emerald-400 text-xs">
              <p className="font-bold flex items-center gap-1 font-mono uppercase tracking-wider">
                <CheckCircle className="h-3.5 w-3.5 text-emerald-400" /> Fully Crushed!
              </p>
              <p className="text-emerald-400/80 mt-1 leading-normal">All outstanding micro-steps are complete. Take a breather—you did amazing!</p>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
