import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { AlertTriangle, Sparkles, Loader2 } from "lucide-react";
import { Task } from "../types";

interface AnxietyInsightProps {
  tasks: Task[];
}

export const AnxietyInsight: React.FC<AnxietyInsightProps> = ({ tasks }) => {
  const [insight, setInsight] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  const activeTasks = tasks.filter((t) => !t.completed);
  const activeTasksCount = activeTasks.length;

  // Track serialized state of active tasks to prevent unnecessary calls (only call when active tasks list changes)
  const tasksKey = JSON.stringify(
    activeTasks.map((t) => ({ id: t.id, completed: t.completed, priority: t.priority, title: t.title }))
  );

  useEffect(() => {
    if (activeTasksCount === 0) {
      setInsight("No active panics right now. Take a deep breath—your mind is clear and you are in full control.");
      return;
    }

    let isMounted = true;
    const fetchInsight = async () => {
      setLoading(true);
      try {
        const response = await fetch("/api/anxiety-insight", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tasks: activeTasks })
        });

        if (!response.ok) {
          throw new Error("Failed to fetch insight");
        }

        const data = await response.json();
        if (isMounted && data.insight) {
          setInsight(data.insight);
        }
      } catch (err) {
        console.warn("Could not get custom AI macro-strategy, using dynamic fallback:", err);
        if (isMounted) {
          const high = activeTasks.filter((t) => t.priority === "High");
          const med = activeTasks.filter((t) => t.priority === "Medium");
          if (high.length > 0) {
            setInsight(`You have ${high.length} High Priority deadlines pending. Tackle "${high[0].title}" first to secure your biggest win today.`);
          } else if (med.length > 0) {
            setInsight(`You have ${med.length} Medium Priority tasks. Focus on "${med[0].title}" to build quick, positive traction.`);
          } else {
            setInsight(`You have ${activeTasks.length} low-urgency tasks. Crack open "${activeTasks[0].title}" to establish solid momentum!`);
          }
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    const timeoutId = setTimeout(() => {
      fetchInsight();
    }, 600);

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, [tasksKey, activeTasksCount]);

  if (activeTasksCount === 0) {
    return null;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="mb-6 rounded-2xl border border-accent/30 bg-surface/80 p-4 shadow-xl"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-accent/10 p-2 text-accent shrink-0 mt-0.5">
          <AlertTriangle className="h-5 w-5 animate-pulse text-accent" />
        </div>
        
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono text-accent uppercase tracking-wider">
              Strategic Emergency Plan
            </span>
            <span className="flex items-center gap-1 text-[9px] bg-accent/15 text-accent font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-accent/25">
              <Sparkles className="h-2.5 w-2.5 text-accent animate-pulse" />
              Proactive Intel
            </span>
          </div>

          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-2 py-1"
              >
                <Loader2 className="h-3 w-3 text-accent animate-spin shrink-0" />
                <span className="text-xs text-muted/80 font-mono italic">
                  Analyzing system state to find route of least resistance...
                </span>
              </motion.div>
            ) : (
              <motion.p
                key="insight"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs md:text-sm font-semibold leading-relaxed text-fg"
              >
                {insight}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
};
