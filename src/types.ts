export interface MicroStep {
  text: string;
  completed: boolean;
}

export interface Task {
  id: string;
  userId: string;
  originalPanic: string;
  title: string;
  priority: "High" | "Medium" | "Low";
  steps: MicroStep[];
  quote: string;
  ai_advice?: string;
  completed: boolean;
  createdAt: number;
  completedAt?: number;
}
