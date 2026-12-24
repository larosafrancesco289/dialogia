// Learning Plan System Types

/** A belief people new to a topic often hold, watched for while it is taught. */
export type PlanMixup = {
  id: string;
  text: string;
  /** The learner's first check showed it, so it opens as one of theirs. */
  shown?: boolean;
};

export type LearningPlan = {
  goal: string; // "Master calculus derivatives"
  /** A short plain-language subject ("Probability", "Rust") that groups tutor chats. */
  subject?: string;
  generatedAt: number; // Unix timestamp
  updatedAt: number; // Last modification time
  version: number; // Schema version (for migrations)
  nodes: LearningPlanNode[]; // Tree structure
  /** The one skill the learner came for, asked by halfway; the last objective when absent. */
  goalSkill?: { nodeId: string; objective: string };
  metadata?: {
    estimatedHours?: number;
    difficulty?: 'beginner' | 'intermediate' | 'advanced';
    prerequisites?: string[]; // External prerequisites (e.g., "algebra")
  };
};

export type LearningPlanNode = {
  id: string; // Unique node ID (e.g., "limits", "chain_rule")
  name: string; // Display name ("Limit Concept")
  description?: string; // Detailed description
  objectives: string[]; // Learning objectives (verifiable outcomes)
  prerequisites: string[]; // Node IDs that must be completed first
  mixups?: PlanMixup[];
  status: 'not_started' | 'in_progress' | 'completed';
  startedAt?: number; // When first worked on
  completedAt?: number; // When marked complete
  /** How a completed topic was closed: shown mastery, declared known, or skipped. */
  completedHow?: 'mastered' | 'known' | 'skipped';
  estimatedMinutes?: number; // Time estimate
  resources?: {
    // Optional learning materials
    type: 'reading' | 'video' | 'practice';
    title: string;
    url?: string;
  }[];
  children?: string[]; // Child node IDs (for hierarchical plans)
};
