import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "15mb" }));

  // API Route: Analyze messy thoughts
  app.post("/api/analyze-panic", async (req, res) => {
    try {
      const { text, tone, file } = req.body;
      if (!text || typeof text !== "string" || text.trim() === "") {
        return res.status(400).json({ error: "Panic text is required" });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        console.error("GEMINI_API_KEY environment variable is missing");
        return res.status(500).json({ error: "Gemini API Key is not configured on the server." });
      }

      // Determine dynamic coaching tone instructions
      let toneInstruction = "";
      if (tone === "tough" || tone === "Tough Love") {
        toneInstruction = "You are a 'Tough Love' coach. Your tone is highly assertive, direct, and slightly strict. Call out procrastination directly, challenge them to start immediately, and use powerful, commanding motivation.";
      } else if (tone === "gentle" || tone === "Gentle Zen") {
        toneInstruction = "You are a 'Gentle Zen' coach. Your tone is calming, highly empathetic, reassuring, and gentle. Reduce their anxiety, validate their feelings, and emphasize peace of mind through tiny, non-threatening micro-actions.";
      } else if (tone === "friend" || tone === "Direct Bestie") {
        toneInstruction = "You are a 'Direct Bestie' coach. Your tone is realistic, casual, slightly humorous, and highly relatable. Talk to them with down-to-earth language, no corporate or professional coach jargon, like a real friend shaking them by the shoulders with a smile.";
      } else {
        toneInstruction = "You are an assertive, elite, and empathetic productivity coach.";
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build"
          }
        }
      });

      const prompt = `You are an elite productivity coach for 'The Last-Minute Life Saver' app.
Personality & Tone Instruction:
${toneInstruction}

The user is panicking and experiencing severe procrastination. They just dumped their messy, unorganized thoughts, assignments, or imminent deadlines in a 'Panic Box'.

${file && file.data && file.mimeType ? `Additionally, the user has attached a file (File name: "${file.name || "attachment"}", MimeType: "${file.mimeType}"). Please dissect this file completely. Extract precise due dates, grading rubrics, exam topics, syllabus elements, or instructions from it to formulate the ultimate action plan and task breakdown.` : ""}

User Input:
"${text}"

Analyze this input (and any attached file's content) and return:
1. A single concise, actionable title summarizing the situation (e.g. "Draft History Essay" instead of "messy history dump").
2. A priority tag: "High" (imminent deadline, high urgency/consequences), "Medium" (important but has some buffer), or "Low" (non-urgent or small task).
3. Exactly 2 to 3 atomic, bite-sized micro-steps that are so easy and small that the user cannot resist starting them right now (avoid vague steps like "study", use "open file and write 1 sentence" or "read first paragraph of prompt"). If there are specific instructions/deadlines in the attached file, reflect them here.
4. A highly motivating coaching quote or statement matching your specified tone and personality that inspires immediate action (max 2 sentences).
5. A context-aware 'ai_advice' statement (max 1 sentence) designed to serve as a high-priority push notification reminder, nudging the user directly about the easiest task and immediate step.`;

      const parts: any[] = [];
      if (file && file.data && file.mimeType) {
        parts.push({
          inlineData: {
            data: file.data,
            mimeType: file.mimeType
          }
        });
      }
      parts.push({
        text: prompt
      });

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              title: { type: "STRING" },
              priority: { type: "STRING", enum: ["High", "Medium", "Low"] },
              steps: {
                type: "ARRAY",
                items: { type: "STRING" },
                description: "List of exactly 2 to 3 micro-steps"
              },
              quote: { type: "STRING" },
              ai_advice: { type: "STRING", description: "Context-aware notification advice text (max 1 sentence)" }
            },
            required: ["title", "priority", "steps", "quote", "ai_advice"]
          }
        }
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("Empty response received from Gemini API");
      }

      const result = JSON.parse(responseText);
      return res.json(result);
    } catch (error: any) {
      console.error("Error analyzing panic text:", error);
      return res.status(500).json({ error: error.message || "Failed to analyze thoughts." });
    }
  });

  // API Route: Generate Anxiety Insights / Macro-Strategy
  app.post("/api/anxiety-insight", async (req, res) => {
    try {
      const { tasks } = req.body;
      const activeTasks = Array.isArray(tasks) ? tasks.filter((t: any) => !t.completed) : [];

      if (activeTasks.length === 0) {
        return res.json({
          insight: "No active panics right now. Take a deep breath—your mind is clear and you are in full control."
        });
      }

      // Fallback dynamic computation (always ready as a smart offline fallback)
      const highPriority = activeTasks.filter((t: any) => t.priority === "High");
      const mediumPriority = activeTasks.filter((t: any) => t.priority === "Medium");
      const lowPriority = activeTasks.filter((t: any) => t.priority === "Low");

      let fallbackInsight = "";
      if (highPriority.length > 0) {
        const topTask = highPriority[0];
        fallbackInsight = `You have ${highPriority.length} High Priority deadline${highPriority.length > 1 ? "s" : ""} looming; your best macro-strategy is to tackle "${topTask.title}" first to clear the highest hurdle.`;
      } else if (mediumPriority.length > 0) {
        const topTask = mediumPriority[0];
        fallbackInsight = `With ${mediumPriority.length} Medium Priority task${mediumPriority.length > 1 ? "s" : ""}, starting with "${topTask.title}" will generate the momentum needed to crush the rest.`;
      } else {
        const topTask = lowPriority[0];
        fallbackInsight = `You have ${lowPriority.length} low-stress task${lowPriority.length > 1 ? "s" : ""}; knock out "${topTask.title}" in the next 15 minutes to secure an easy win.`;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.json({ insight: fallbackInsight });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build"
          }
        }
      });

      const tasksSummary = activeTasks.map((t: any) => `- "${t.title}" (Priority: ${t.priority}, Steps: ${t.steps ? t.steps.length : 0})`).join("\n");

      const prompt = `You are an elite, highly empathetic and strategic productivity coach.
The user has the following active tasks causing them anxiety:
${tasksSummary}

Generate a single-sentence macro-strategy to help them overcome their procrastination. 
Requirements:
1. It MUST be exactly one sentence.
2. It should highlight any priority bottlenecks (e.g., number of High Priority deadlines).
3. It must advise them on which specific task to start first to build maximum momentum and list the reason why.
4. Keep the tone warm, clear, direct, and actionable. Avoid generic fluff.

Return your response in JSON format with a single key "insight".
Example:
{
  "insight": "You have 3 High Priority deadlines stacked for tomorrow morning; your best move is to complete the 15-minute History task first to build momentum."
}`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              insight: { type: "STRING" }
            },
            required: ["insight"]
          }
        }
      });

      const responseText = response.text;
      if (responseText) {
        const parsed = JSON.parse(responseText);
        if (parsed && parsed.insight) {
          return res.json({ insight: parsed.insight });
        }
      }

      return res.json({ insight: fallbackInsight });
    } catch (error) {
      console.error("Error generating anxiety insight:", error);
      return res.json({
        insight: "You have active tasks waiting. Pick the easiest micro-step from your highest priority task and spend just 5 minutes on it."
      });
    }
  });

  // Serve static assets or mount Vite dev server
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
