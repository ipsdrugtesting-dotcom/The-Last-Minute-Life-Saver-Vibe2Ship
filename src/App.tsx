import { useState, useEffect } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { collection, query, where, onSnapshot, doc, addDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { motion, AnimatePresence } from "motion/react";
import {
  Sparkles,
  LogOut,
  BrainCircuit,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
  Flame,
  CheckCircle,
  Clock,
  Dumbbell,
  Bell,
  BellRing,
  BellOff
} from "lucide-react";

import { auth, db, signInWithGoogle, signInAsGuest, logout, logAnalyticsEvent } from "./lib/firebase";
import { Task, MicroStep } from "./types";
import { PanicBox } from "./components/PanicBox";
import { TaskCard } from "./components/TaskCard";
import { AnxietyInsight } from "./components/AnxietyInsight";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<string>("default");

  // 1a. Request native browser Notification permission on initialize
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotificationPermission(Notification.permission);
      
      if (Notification.permission === "default") {
        Notification.requestPermission().then((permission) => {
          setNotificationPermission(permission);
        }).catch((err) => {
          console.warn("Failed requesting notification permission on startup:", err);
        });
      }
    } else {
      setNotificationPermission("unsupported");
    }
  }, []);

  // 1b. Periodic high-priority uncompleted task desktop reminder check (every 30 minutes)
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted" || tasks.length === 0) {
      return;
    }

    const checkHighPriorityAndNotify = () => {
      // Find all uncompleted High Priority tasks
      const activeHighTasks = tasks.filter((t) => t.priority === "High" && !t.completed);
      
      if (activeHighTasks.length > 0) {
        // Trigger context-aware desktop notifications with the ai_advice or quote text
        activeHighTasks.forEach((task) => {
          const title = `⚠️ High Priority Deadline: ${task.title}`;
          const body = task.ai_advice || task.quote || "You have a high-priority task waiting—let's do just 5 minutes on the first micro-step right now!";
          
          try {
            const notif = new Notification(title, {
              body: body,
              icon: "/favicon.ico",
              tag: `reminder-${task.id}`,
              requireInteraction: true
            });

            notif.onclick = () => {
              window.focus();
              notif.close();
            };
          } catch (e) {
            console.error("Failed to generate desktop push reminder:", e);
          }
        });
      }
    };

    // Run safe initial check after 8 seconds of mount
    const startupTimeout = setTimeout(checkHighPriorityAndNotify, 8000);

    // Main 30-minute periodic check
    const checkInterval = setInterval(checkHighPriorityAndNotify, 30 * 60 * 1000);

    return () => {
      clearTimeout(startupTimeout);
      clearInterval(checkInterval);
    };
  }, [tasks]);

  const triggerTestNotification = () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      alert("Push notifications are not supported in your current browser.");
      return;
    }

    const sendTest = () => {
      try {
        const notif = new Notification("🔔 Last-Minute Life Saver Test", {
          body: "Standard desktop push notifications are running perfectly! Uncompleted 'High Priority' tasks will remind you every 30 minutes.",
          requireInteraction: false
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      } catch (e) {
        alert("Push notifications could not be completed inside this preview iframe. Please ensure notifications are enabled for this origin.");
      }
    };

    if (Notification.permission !== "granted") {
      Notification.requestPermission().then((perm) => {
        setNotificationPermission(perm);
        if (perm === "granted") {
          sendTest();
        } else {
          alert(`Permission state is '${perm}'. Please click the lock icon in your address bar and allow Notifications to enable.`);
        }
      });
    } else {
      sendTest();
    }
  };

  // 1. Listen to Authentication changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        localStorage.removeItem("demo_guest_user");
      } else {
        const savedDemoUser = localStorage.getItem("demo_guest_user");
        if (savedDemoUser) {
          setUser(JSON.parse(savedDemoUser));
        } else {
          setUser(null);
        }
      }
      setLoadingAuth(false);
    });
    return () => unsubscribe();
  }, []);

  // 2. Listen to Firestore Task updates for logged-in user (Strict Data Isolation)
  useEffect(() => {
    if (!user) {
      setTasks([]);
      return;
    }

    if (user.uid === "guest-demo") {
      const localTasksStr = localStorage.getItem("demo_tasks");
      const localTasks = localTasksStr ? JSON.parse(localTasksStr) : [];
      setTasks(localTasks);
      return;
    }

    // Query tasks specifically matching current user's UID to ensure complete multi-user separation
    const q = query(
      collection(db, "tasks"),
      where("userId", "==", user.uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const fetched: Task[] = [];
        snapshot.forEach((d) => {
          fetched.push({ id: d.id, ...d.data() } as Task);
        });
        // Sort in memory by creation time descending to bypass manual index building overhead
        fetched.sort((a, b) => b.createdAt - a.createdAt);
        setTasks(fetched);
      },
      (error) => {
        console.error("Firestore loading error:", error);
        setActionError("Failed to synchronize tasks from the secure database.");
      }
    );

    return () => unsubscribe();
  }, [user]);

  // 3. Analyze Panic Input & Generate micro-steps
  const handleAnalyzePanic = async (
    text: string,
    tone: string,
    file?: { data: string; mimeType: string; name: string } | null
  ) => {
    if (!user) return;
    setIsAnalyzing(true);
    setActionError(null);

    try {
      const response = await fetch("/api/analyze-panic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, tone, file })
      });

      if (!response.ok) {
        const errJson = await response.json();
        throw new Error(errJson.error || "Failed to analyze raw panic log.");
      }

      const data = await response.json();

      // Structure newly generated task document
      const newTaskData = {
        userId: user.uid,
        originalPanic: text,
        title: data.title || "Quick Focus Blitz",
        priority: data.priority || "Medium",
        steps: (data.steps || []).map((stepText: string) => ({
          text: stepText,
          completed: false
        })),
        quote: data.quote || "Stop talking, start doing. Action cures fear.",
        ai_advice: data.ai_advice || data.quote || "You have an important task waiting—let's do just 5 minutes on the first micro-step right now!",
        completed: false,
        createdAt: Date.now()
      };

      if (user.uid === "guest-demo") {
        const updatedTasks = [{ id: `demo-${Date.now()}`, ...newTaskData }, ...tasks];
        setTasks(updatedTasks);
        localStorage.setItem("demo_tasks", JSON.stringify(updatedTasks));
      } else {
        // Persist to Cloud Firestore securely
        await addDoc(collection(db, "tasks"), newTaskData);
      }

      // Log proactive custom event to Firebase Analytics
      logAnalyticsEvent("panic_submitted", {
        tone,
        priority: newTaskData.priority,
        steps_count: newTaskData.steps.length,
        text_length: text.length
      });
    } catch (err: any) {
      console.error("Analysis handler failure:", err);
      setActionError(err.message || "An error occurred during coaching. Please check your network or API keys.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // 4. Toggle Step completion inside a task
  const handleToggleStep = async (taskId: string, stepIndex: number) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    try {
      const updatedSteps = task.steps.map((step, idx) =>
        idx === stepIndex ? { ...step, completed: !step.completed } : step
      );

      // Auto-mark task complete if all micro-steps are checked
      const allStepsDone = updatedSteps.every((s) => s.completed);

      if (user && user.uid === "guest-demo") {
        const updatedTasks = tasks.map((t) =>
          t.id === taskId
            ? { ...t, steps: updatedSteps, completed: allStepsDone, completedAt: allStepsDone ? Date.now() : null }
            : t
        );
        setTasks(updatedTasks);
        localStorage.setItem("demo_tasks", JSON.stringify(updatedTasks));
        return;
      }

      await updateDoc(doc(db, "tasks", taskId), {
        steps: updatedSteps,
        completed: allStepsDone,
        completedAt: allStepsDone ? Date.now() : null
      });
    } catch (err) {
      console.error("Error toggling step:", err);
      setActionError("Failed to update step progress.");
    }
  };

  // 5. Direct complete/incomplete toggle of the entire task
  const handleToggleComplete = async (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    try {
      const nextCompletedState = !task.completed;
      // Mark all sub-steps completed/incompleted in sync
      const updatedSteps = task.steps.map((s) => ({
        ...s,
        completed: nextCompletedState
      }));

      if (user && user.uid === "guest-demo") {
        const updatedTasks = tasks.map((t) =>
          t.id === taskId
            ? { ...t, completed: nextCompletedState, steps: updatedSteps, completedAt: nextCompletedState ? Date.now() : null }
            : t
        );
        setTasks(updatedTasks);
        localStorage.setItem("demo_tasks", JSON.stringify(updatedTasks));
        return;
      }

      await updateDoc(doc(db, "tasks", taskId), {
        completed: nextCompletedState,
        steps: updatedSteps,
        completedAt: nextCompletedState ? Date.now() : null
      });
    } catch (err) {
      console.error("Error toggling task completion:", err);
      setActionError("Failed to update task completion.");
    }
  };

  // 6. Delete a task
  const handleDeleteTask = async (taskId: string) => {
    if (user && user.uid === "guest-demo") {
      const updatedTasks = tasks.filter((t) => t.id !== taskId);
      setTasks(updatedTasks);
      localStorage.setItem("demo_tasks", JSON.stringify(updatedTasks));
      return;
    }

    try {
      await deleteDoc(doc(db, "tasks", taskId));
    } catch (err) {
      console.error("Error deleting task:", err);
      setActionError("Failed to delete task record.");
    }
  };

  // 7. Dynamic Secure Sign-In Handlers
  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      console.error("Sign-in failure:", err);
      if (err.code === "auth/popup-closed-by-user" || err.message?.includes("closed-by-user") || err.code === "auth/cancelled-popup-request") {
        setAuthError(
          "The sign-in popup was closed before authentication could complete. This is common when running inside preview iframes where popups are restricted. Try clicking again, allowing popups in your browser, or click the 'Guest Sign-In' button below to instantly access the application!"
        );
      } else {
        setAuthError(err.message || "Failed to authenticate using Google. Please try Guest Sign-In below.");
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGuestSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInAsGuest();
    } catch (err: any) {
      console.warn("Firebase Anonymous Sign-In failed or was restricted, falling back to Local Demo Mode:", err);
      // Fallback: Create a fully functional local guest demo user
      const mockUser = {
        uid: "guest-demo",
        displayName: "Guest",
        isAnonymous: true,
        photoURL: null
      };
      setUser(mockUser as any);
      localStorage.setItem("demo_guest_user", JSON.stringify(mockUser));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      if (user && user.uid === "guest-demo") {
        localStorage.removeItem("demo_guest_user");
        setUser(null);
        setTasks([]);
      } else {
        await logout();
      }
    } catch (err) {
      console.error("Error logging out:", err);
    }
  };

  // Stats computation for motivating the user
  const activeTasks = tasks.filter((t) => !t.completed);
  const completedTasks = tasks.filter((t) => t.completed);
  const totalMicroSteps = tasks.reduce((sum, t) => sum + t.steps.length, 0);
  const completedMicroSteps = tasks.reduce((sum, t) => sum + t.steps.filter((s) => s.completed).length, 0);

  // Loading Screen
  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg relative overflow-hidden font-mono">
        <div className="scanline"></div>
        <div className="blob blob-1"></div>
        <div className="blob blob-3"></div>
        
        <div className="text-center space-y-4 z-10">
          <div className="relative inline-flex">
            <BrainCircuit className="h-12 w-12 text-accent animate-pulse" />
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-accent"></span>
            </span>
          </div>
          <p className="font-mono text-xs tracking-wider text-muted uppercase animate-pulse">
            Establishing secure coaching connection...
          </p>
        </div>
      </div>
    );
  }

  // --- LANDING PAGE (Google Authentication Required) ---
  if (!user) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-bg flex flex-col justify-between">
        {/* Neon decorative layout grids & blobs */}
        <div className="scanline" />
        <div className="blob blob-1" />
        <div className="blob blob-2" />
        <div className="blob blob-3 opacity-15" />

        <header className="w-full max-w-7xl mx-auto px-6 py-6 flex items-center justify-between z-10 border-b border-border/40">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-accent/10 border border-accent/25 p-2 text-accent">
              <BrainCircuit className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <span className="font-display text-base font-extrabold tracking-tight text-fg block">
                The Last-Minute Life Saver
              </span>
              <span className="text-[9px] text-muted font-mono uppercase block tracking-wider">
                System Active • Ver 2.0
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-4xl mx-auto px-6 flex flex-col justify-center items-center text-center z-10 py-16">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="space-y-6"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full bg-accent/10 border border-accent/25 px-4 py-1 text-[10px] font-mono font-bold text-accent uppercase tracking-wider">
              <Flame className="h-3.5 w-3.5 animate-pulse" /> Procrastination-Buster Engine
            </div>

            <h1 className="font-display text-4xl sm:text-7xl font-extrabold tracking-tight text-fg leading-none">
              Overcome Procrastination <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent to-orange-400">
                In Exact Micro-Steps.
              </span>
            </h1>

            <p className="max-w-2xl mx-auto text-sm sm:text-base text-muted leading-relaxed font-semibold">
              Staring at a blank screen? Panicking about imminent deadlines? Type your chaotic thoughts, unorganized assignments, or imminent deadlines in the <strong className="text-fg">Panic Box</strong>. We break it down into immediate atomic steps.
            </p>

            {authError && (
              <div className="max-w-2xl mx-auto rounded-2xl border border-accent/30 bg-accent/5 p-4 text-left flex items-start gap-3 mt-4">
                <AlertCircle className="h-5 w-5 text-accent shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-display text-sm font-bold text-accent uppercase tracking-wider font-mono">Sign-In Notice</h4>
                  <p className="text-xs text-fg/80 leading-relaxed mt-0.5">{authError}</p>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-center items-center gap-4 pt-4">
              <button
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="w-full sm:w-auto flex items-center justify-center gap-3 rounded-2xl bg-card border border-border hover:border-accent px-6 py-4 text-sm font-bold text-fg transition-all cursor-pointer hover:shadow-[0_0_20px_rgba(255,77,0,0.15)] active:scale-98 disabled:opacity-50"
              >
                {/* Official SVG Google Logo */}
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12.24 10.285V14.4h6.887c-.275 1.565-1.88 4.604-6.887 4.604-4.33 0-7.859-3.579-7.859-7.989 0-4.41 3.529-7.989 7.859-7.989 2.46 0 4.105 1.025 5.047 1.926l3.245-3.125C18.232 1.764 15.547 1 12.24 1 5.48 1 0 6.48 0 13.24s5.48 12.24 12.24 12.24c7.058 0 11.758-4.965 11.758-11.96 0-.804-.085-1.42-.19-2.235H12.24z"
                  />
                </svg>
                <span>{isSigningIn ? "Connecting..." : "Continue with Google Sign-In"}</span>
              </button>

              <button
                onClick={handleGuestSignIn}
                disabled={isSigningIn}
                className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-2xl bg-accent hover:bg-accent/90 text-bg px-6 py-4 text-sm font-bold shadow-lg shadow-accent/25 transition-all cursor-pointer active:scale-98 disabled:opacity-50 hover:shadow-[0_4px_24px_rgba(255,77,0,0.4)]"
              >
                <Sparkles className="h-4 w-4" />
                <span>Try Demo Mode (Instant Guest Sign-In)</span>
              </button>
            </div>
          </motion.div>

          {/* Visual Showcase Feature Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 text-left w-full">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="h-10 w-10 rounded-xl bg-accent/15 flex items-center justify-center text-accent text-lg font-bold mb-4 border border-accent/20">
                🤯
              </div>
              <h3 className="font-display font-extrabold text-fg text-base">Unload the Mess</h3>
              <p className="mt-2 text-xs text-muted leading-relaxed">
                Type anything from "I'm scared of my midterm" to raw complex lists. No order or sanity required.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="h-10 w-10 rounded-xl bg-accent/15 flex items-center justify-center text-accent text-lg font-bold mb-4 border border-accent/20">
                ⚡
              </div>
              <h3 className="font-display font-extrabold text-fg text-base">Atomic Breakdown</h3>
              <p className="mt-2 text-xs text-muted leading-relaxed">
                Gemini extracts exactly 2-3 tiny micro-steps. They are so small that saying "no" is impossible.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="h-10 w-10 rounded-xl bg-accent/15 flex items-center justify-center text-accent text-lg font-bold mb-4 border border-accent/20">
                👊
              </div>
              <h3 className="font-display font-extrabold text-fg text-base">Assertive Support</h3>
              <p className="mt-2 text-xs text-muted leading-relaxed">
                Receive custom tough-love, zen guidelines, or real-world friend quotes to unlock instant focus.
              </p>
            </div>
          </div>
        </main>

        <footer className="w-full text-center py-6 text-[10px] font-mono text-muted border-t border-border/40 z-10 bg-bg">
          <p>© 2026 THE LAST-MINUTE LIFE SAVER. POWERED BY GEMINI & SECURE FIRESTORE.</p>
        </footer>
      </div>
    );
  }

  // --- MAIN DASHBOARD (Authenticated State) ---
  return (
    <div className="min-h-screen bg-bg flex flex-col justify-between relative overflow-hidden">
      {/* Background decorations */}
      <div className="scanline" />
      <div className="blob blob-1" />
      <div className="blob blob-2" />
      
      {/* Top Navigation / App Bar */}
      <nav className="bg-card/90 backdrop-blur-md border-b border-border px-6 py-4 sticky top-0 z-20 shadow-xl">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-accent/10 border border-accent/25 p-2 text-accent shadow-lg shadow-accent/5">
              <BrainCircuit className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <span className="font-display text-base font-extrabold tracking-tight text-fg block">
                Last-Minute Life Saver
              </span>
              <span className="text-[9px] text-muted font-mono uppercase tracking-wider block">Proactive Anti-Procrastination Engine</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Notification Permission Status and Test trigger */}
            <button
              onClick={triggerTestNotification}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider cursor-pointer transition-all ${
                notificationPermission === "granted"
                  ? "bg-accent/10 border-accent/25 text-accent hover:bg-accent/20"
                  : notificationPermission === "denied"
                  ? "bg-rose-500/10 border-rose-500/20 text-rose-400 hover:bg-rose-500/20"
                  : "bg-amber-500/10 border-amber-500/20 text-amber-400 hover:bg-amber-500/20"
              }`}
              title={
                notificationPermission === "granted"
                  ? "Notifications are enabled! Click to send a test notification."
                  : "Notifications are disabled. Click to grant permissions or run a test."
              }
            >
              {notificationPermission === "granted" ? (
                <BellRing className="h-3.5 w-3.5 text-accent animate-bounce" />
              ) : (
                <BellOff className="h-3.5 w-3.5 text-amber-500" />
              )}
              <span className="hidden md:inline">
                {notificationPermission === "granted" ? "Push Active" : "Enable Push"}
              </span>
            </button>

            {/* User Details */}
            <div className="flex items-center gap-2.5 bg-surface border border-border rounded-xl px-3 py-1.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || "User"}
                  className="h-7 w-7 rounded-full object-cover border border-accent/20"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="h-7 w-7 rounded-full bg-accent/10 flex items-center justify-center text-accent text-xs font-bold font-display">
                  {user.isAnonymous ? "👑" : (user.displayName ? user.displayName[0] : "G")}
                </div>
              )}
              <span className="hidden sm:inline text-xs font-semibold text-fg/90">
                {user.isAnonymous ? "Guest Mode" : (user.displayName || "Rescue Target")}
              </span>
            </div>

            {/* Logout */}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-xl bg-surface border border-border hover:border-accent px-3.5 py-1.5 text-xs font-bold text-muted hover:text-fg hover:shadow-[0_0_15px_rgba(255,77,0,0.15)] transition-all cursor-pointer"
              title="Logout"
            >
              <LogOut className="h-3.5 w-3.5 text-accent" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Main Workspace */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-6 py-8 z-10">
        {/* Banner Alert for Action Errors */}
        {actionError && (
          <div className="mb-6 rounded-2xl border border-accent/30 bg-accent/5 p-4 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-accent shrink-0 mt-0.5" />
            <div className="flex-grow">
              <h4 className="font-display text-sm font-bold text-accent uppercase tracking-wider font-mono">Database Sync Issue</h4>
              <p className="text-xs text-fg/80 leading-normal mt-0.5">{actionError}</p>
            </div>
            <button
              onClick={() => setActionError(null)}
              className="text-accent hover:underline text-xs font-mono font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Strategic Anxiety Insight Banner */}
        <AnxietyInsight tasks={tasks} />

        {/* Dashboard Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Input Panel & Analytics */}
          <div className="lg:col-span-5 space-y-6">
            <PanicBox onAnalyze={handleAnalyzePanic} isLoading={isAnalyzing} />

            {/* Coach's Mindset Analytics Panel */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-2xl relative overflow-hidden">
              <h3 className="font-display font-extrabold text-fg text-sm flex items-center gap-2">
                <Flame className="h-4 w-4 text-accent animate-pulse" /> Focus Momentum
              </h3>
              <p className="text-xs text-muted mt-1">Real-time stats of your battle with procrastination.</p>

              <div className="grid grid-cols-2 gap-4 mt-5">
                <div className="bg-surface rounded-2xl p-4 border border-border">
                  <span className="text-[9px] font-mono font-bold text-muted uppercase tracking-wider block">Panics Handled</span>
                  <span className="text-2xl font-black text-accent font-mono mt-1 block">
                    {tasks.length}
                  </span>
                </div>
                <div className="bg-emerald-500/5 rounded-2xl p-4 border border-emerald-500/20">
                  <span className="text-[9px] font-mono font-bold text-emerald-400 uppercase tracking-wider block">Fully Saved</span>
                  <span className="text-2xl font-black text-emerald-400 font-mono mt-1 block">
                    {completedTasks.length}
                  </span>
                </div>
              </div>

              {/* Progress on Atomic Tasks */}
              <div className="mt-5 bg-accent/5 rounded-2xl p-4 border border-accent/15">
                <div className="flex justify-between items-center text-xs text-fg font-bold">
                  <span className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider">
                    <CheckCircle className="h-3.5 w-3.5 text-accent animate-pulse" /> Milestones Crushed
                  </span>
                  <span className="font-mono bg-accent/15 text-accent border border-accent/20 px-2.5 py-0.5 rounded-full text-xs">
                    {completedMicroSteps}/{totalMicroSteps}
                  </span>
                </div>
                {totalMicroSteps > 0 ? (
                  <div className="mt-3">
                    <div className="h-1.5 w-full bg-surface rounded-full overflow-hidden">
                      <div
                        className="h-full bg-accent rounded-full transition-all duration-500"
                        style={{ width: `${Math.round((completedMicroSteps / totalMicroSteps) * 100)}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-[10px] text-muted font-mono italic mt-2.5 leading-normal">Submit messy tasks in the Panic Box to generate action steps.</p>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Active and Completed Action Plans */}
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-accent" />
                <h2 className="font-display text-lg font-bold text-fg">Your Structured Action Plans</h2>
              </div>
              <span className="text-[10px] font-bold text-accent bg-accent/15 border border-accent/20 rounded-full px-3 py-1 font-mono uppercase tracking-wider">
                {activeTasks.length} active
              </span>
            </div>

            {/* List of Tasks */}
            {tasks.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-border p-12 text-center bg-card shadow-2xl">
                <div className="h-12 w-12 rounded-full bg-surface border border-border flex items-center justify-center text-muted mx-auto">
                  <Clock className="h-6 w-6" />
                </div>
                <h4 className="mt-4 font-display font-extrabold text-fg text-base">Perfect Quiet... or Procrastination?</h4>
                <p className="mt-2 text-xs text-muted max-w-sm mx-auto leading-relaxed">
                  There are no current urgent tasks. If there's something you are putting off, drop a quick dump of your situation in the Panic Box!
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                <AnimatePresence mode="popLayout">
                  {tasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onToggleStep={handleToggleStep}
                      onDelete={handleDeleteTask}
                      onToggleComplete={handleToggleComplete}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="bg-card border-t border-border py-6 text-center text-[10px] font-mono text-muted mt-12 z-10">
        <p>© 2026 THE LAST-MINUTE LIFE SAVER. SECURED AUTHENTICATION & ENCRYPTED FIRESTORE DATA PROTECTION.</p>
      </footer>
    </div>
  );
}
