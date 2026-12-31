// src/lib/goalDomain.ts
/**
 * Curated keyword-to-domain classification for 90-day focus objectives,
 * broad low-load baselines, tailored supportive routines, and coherent
 * single-objective validation.
 */

export type GoalDomain =
  | "academics"
  | "athletics"
  | "engineering"
  | "intellectual"
  | "financial"
  | "career"
  | "health"
  | "general";

export interface BaselineOption {
  text: string;
  domain: GoalDomain;
  label: string;
}

export interface DomainInterstitialCopy {
  badge: string;
  headline: string;
  detail: string;
}

export const DOMAIN_LABELS: Record<GoalDomain, string> = {
  academics: "Academics",
  athletics: "Athletics",
  engineering: "Building & Tech",
  intellectual: "Reading & Learning",
  financial: "Finance",
  career: "Career & Work",
  health: "Health & Mind",
  general: "Custom Focus",
};

/**
 * Moderately broad, approachable single-objective baselines.
 * Kept concise and single-clause to prevent cognitive overload or multi-goal false positives.
 */
export const PROVEN_BASELINES: BaselineOption[] = [
  {
    text: "Run consistently to build endurance",
    domain: "athletics",
    label: "Athletics",
  },
  {
    text: "Study daily to master my coursework",
    domain: "academics",
    label: "Academics",
  },
  {
    text: "Build my core software project",
    domain: "engineering",
    label: "Building & Tech",
  },
  {
    text: "Read daily to sharpen my thinking",
    domain: "intellectual",
    label: "Reading & Learning",
  },
  {
    text: "Save consistently for a 3-month reserve",
    domain: "financial",
    label: "Finance",
  },
];

/**
 * Curated, high-signal domain vocabulary (vast enough for common synonyms
 * and specific pursuits without turning into noisy catch-all matching).
 */
const DOMAIN_KEYWORDS: Record<Exclude<GoalDomain, "general">, string[]> = {
  academics: [
    "study", "studying", "studied", "studies",
    "exam", "exams", "test", "tests", "midterm", "midterms", "final", "finals", "quiz", "quizzes",
    "school", "college", "university", "semester", "term", "quarter", "gpa", "grade", "grades",
    "homework", "assignment", "assignments", "syllabus", "course", "courses", "coursework", "class", "classes",
    "lecture", "lectures", "textbook", "flashcard", "flashcards", "anki", "revise", "revision", "memorize",
    "thesis", "dissertation", "degree", "diploma", "academic", "academics", "tutor", "scholarship",
    "math", "mathematics", "calculus", "algebra", "geometry", "statistics", "physics", "chemistry",
    "biology", "anatomy", "economics", "biochemistry", "organic", "engineering exam",
    "sat", "act", "gre", "gmat", "lsat", "mcat", "usmle", "upsc", "jee", "neet", "gate", "bar exam",
    "certification", "certified", "cert", "research paper", "essay", "pass my",
  ],
  athletics: [
    "run", "running", "ran", "runner", "jog", "jogging", "sprint", "sprinting",
    "marathon", "half-marathon", "5k", "10k", "21k", "track", "pace", "mileage", "miles", "km",
    "cardio", "aerobic", "endurance", "stamina", "vo2",
    "gym", "workout", "workouts", "exercise", "exercising", "train", "training",
    "lift", "lifting", "weights", "weightlifting", "powerlifting", "bodybuilding", "hypertrophy",
    "strength", "muscle", "muscles", "calisthenics", "pushup", "pushups", "pullup", "pullups", "squat", "squats", "deadlift", "bench", "plank",
    "crossfit", "hiit", "swim", "swimming", "laps", "cycle", "cycling", "bike", "biking", "peloton",
    "hike", "hiking", "climb", "climbing", "bouldering", "rowing", "box", "boxing", "kickboxing", "mma", "judo", "bjj", "wrestling",
    "yoga", "pilates", "mobility", "stretch", "stretching", "flexibility",
    "sport", "sports", "athletic", "athletics", "athlete", "fitness", "physique", "lean", "bulk", "cut", "lose fat",
    "basketball", "soccer", "football", "tennis", "badminton", "cricket", "volleyball", "golf",
  ],
  engineering: [
    "code", "coding", "program", "programming", "programmer", "developer", "dev", "software",
    "app", "apps", "web", "website", "webapp", "saas", "mvp", "api", "backend", "frontend", "fullstack",
    "ship", "shipping", "deploy", "launch", "github", "git", "repo", "open source",
    "python", "javascript", "typescript", "react", "nextjs", "node", "rust", "golang", "java", "kotlin", "swift", "flutter", "sql", "database",
    "system design", "architecture", "algorithm", "algorithms", "leetcode", "data structures",
    "ai", "machine learning", "ml", "devops", "docker", "kubernetes", "cloud", "aws",
    "game dev", "unity", "unreal", "godot", "hardware", "robotics", "electronics",
  ],
  intellectual: [
    "read", "reading", "book", "books", "novel", "novels", "literature", "library", "pages", "nonfiction", "biography",
    "write", "writing", "author", "journal", "journaling", "blog", "newsletter", "articles", "script",
    "language", "languages", "fluent", "fluency", "vocabulary", "grammar", "duolingo", "vocab",
    "spanish", "french", "german", "japanese", "mandarin", "chinese", "korean", "italian", "portuguese", "arabic", "hindi",
    "philosophy", "psychology", "history", "think", "thinking", "critical thinking", "logic", "chess",
    "music", "piano", "guitar", "violin", "drums", "sing", "singing", "vocal", "produce", "drawing", "sketch", "paint", "painting", "design", "ui", "ux",
  ],
  financial: [
    "money", "save", "saving", "savings", "reserve", "cushion", "emergency fund", "budget", "budgeting",
    "debt", "loan", "loans", "mortgage", "credit card", "pay off", "payoff",
    "invest", "investing", "investment", "investments", "portfolio", "stock", "stocks", "etf", "index fund", "mutual fund",
    "retire", "retirement", "401k", "roth", "wealth", "net worth", "financial", "finance", "finances",
    "income", "revenue", "profit", "sales", "freelance", "freelancing", "side hustle", "cash flow", "frugal", "spending", "expenses", "taxes",
  ],
  career: [
    "job", "career", "interview", "interviews", "resume", "cv", "cover letter", "portfolio", "linkedin", "apply", "job hunt", "job search",
    "promotion", "promoted", "raise", "manager", "leadership", "lead", "executive", "management",
    "business", "company", "startup", "founder", "entrepreneur", "agency", "consulting",
    "client", "clients", "outreach", "cold email", "networking", "network", "pitch", "presentation", "public speaking",
    "marketing", "brand", "growth", "customers", "users", "subscribers",
  ],
  health: [
    "health", "healthy", "sleep", "sleeping", "bedtime", "wake", "wake up", "morning routine", "circadian",
    "meditate", "meditation", "mindful", "mindfulness", "breathwork", "breathing", "calm", "stress", "anxiety", "burnout", "therapy",
    "diet", "nutrition", "eat", "eating", "clean eating", "calories", "macros", "protein", "vegetables", "sugar", "junk food", "fasting",
    "water", "hydrate", "hydration", "posture", "walk", "walking", "steps", "sunlight",
    "screen time", "dopamine", "scroll", "scrolling", "sober", "sobriety", "alcohol", "quit smoking", "vape", "quit vaping",
  ],
};

const TAILORED_FOCUS_SUGGESTIONS: Record<GoalDomain, string[]> = {
  academics: [
    "Study core chapter (45m)",
    "Solve 1 practice problem set",
    "Make 20 recall flashcards",
  ],
  athletics: [
    "Run 2 km easy pace",
    "25m endurance session",
    "20m mobility and stride work",
  ],
  engineering: [
    "Build and test 1 core piece",
    "45m uninterrupted build block",
    "Fix the top open blocker",
  ],
  intellectual: [
    "Read 20 quiet pages",
    "Write 5 key chapter notes",
    "25m focused reading block",
  ],
  financial: [
    "Audit this week's spending",
    "Move savings before spending",
    "Cancel 1 unused expense",
  ],
  career: [
    "Finish 1 high-impact task",
    "Send 2 warm outreach notes",
    "45m portfolio or prep block",
  ],
  health: [
    "20m outdoor brisk walk",
    "10m quiet breathing reset",
    "Set screens off 45m pre-bed",
  ],
  general: [
    "Finish today's main step",
    "45m focused work block",
    "Map the next 3 concrete steps",
  ],
};

const TAILORED_ROUTINES: Record<GoalDomain, string[]> = {
  academics: [
    "45m phone-free study sprint",
    "20 active-recall flashcards",
    "1 timed exam problem",
    "Summarize notes from memory",
    "Stage tomorrow's study desk",
    "In bed for 7.5h sleep",
  ],
  athletics: [
    "30m run or training",
    "8m dynamic joint warmup",
    "Hit protein & water goal",
    "Log sets, reps, or pace",
    "Lay out workout gear",
    "In bed for 7.5h recovery",
  ],
  engineering: [
    "90m distraction-free build",
    "Ship one clean commit",
    "Mute chat while coding",
    "Write tomorrow's first task",
    "15m quick code cleanup",
    "Ask 1 user for feedback",
  ],
  intellectual: [
    "Read 20 quiet pages",
    "20m deliberate skill drill",
    "Write 3 key takeaways",
    "Review yesterday's notes",
    "Swap scrolling for practice",
    "Listen to target audio",
  ],
  financial: [
    "Log every daily spend",
    "Cook meals at home",
    "24h pause before buying",
    "Auto-transfer to savings",
    "Check daily budget cap",
    "30m income skill work",
  ],
  career: [
    "90m high-leverage work",
    "Send 2 key outreach notes",
    "30m interview or craft prep",
    "Batch emails twice daily",
    "Set tomorrow's #1 task",
    "Message 1 mentor or peer",
  ],
  health: [
    "15m morning outdoor light",
    "10m quiet breathwork",
    "Drink 2.5L water daily",
    "Screens off 45m pre-bed",
    "20m phone-free walk",
    "Prep whole-food meals",
  ],
  general: [
    "45m distraction-free block",
    "Stage tomorrow's #1 priority",
    "Zero phone first 20 mins",
    "20m core skill practice",
    "2m evening progress check",
    "In bed for 7.5h sleep",
  ],
};

const DOMAIN_INTERSTITIAL_COPY: Record<GoalDomain, DomainInterstitialCopy> = {
  academics: {
    badge: "Academics",
    headline: "Steady daily recall compounds understanding better than last-minute cramming.",
    detail: "Next, pick a few small study routines you can finish even on busy lecture days.",
  },
  athletics: {
    badge: "Athletics",
    headline: "Consistent sub-maximal sessions build endurance more reliably than all-out sprints.",
    detail: "Next, choose lightweight training and recovery routines to keep your body resilient.",
  },
  engineering: {
    badge: "Building & Tech",
    headline: "Projects stall from scattered scope—never from small, daily shipped increments.",
    detail: "Next, lock in a few protective build habits so daily distractions stay outside your focus block.",
  },
  intellectual: {
    badge: "Reading & Learning",
    headline: "20 deliberate minutes a day compounds into 30+ hours of mastery in 90 days.",
    detail: "Next, choose lightweight daily practice routines that make starting effortless.",
  },
  financial: {
    badge: "Finance",
    headline: "Automatic daily awareness outperforms complex spreadsheets every single month.",
    detail: "Next, pick simple daily financial habits that steadily widen your margin.",
  },
  career: {
    badge: "Career & Work",
    headline: "High-conviction daily output separates compounding careers from busy weeks.",
    detail: "Next, anchor up to 5 repeatable habits that keep your leverage visible every day.",
  },
  health: {
    badge: "Health & Mind",
    headline: "Energy is the foundation behind every other goal—and rhythm drives energy.",
    detail: "Next, select sustainable health routines built for real schedules, not ideal ones.",
  },
  general: {
    badge: "90-Day Focus Locked",
    headline: "Clear direction paired with small daily routines turns effort into measurable trajectory.",
    detail: "Next, pick up to 5 supportive habits that directly feed your goal.",
  },
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesKeyword(normalizedText: string, keyword: string): boolean {
  const k = keyword.toLowerCase().trim();
  if (!k) return false;
  // Multi-word phrases can use simple bounded check; single tokens require word boundaries
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(k)}(?:$|[^a-z0-9])`, "i");
  return pattern.test(normalizedText);
}

/**
 * Scores all matching domains from a free-text objective.
 */
export function scoreGoalDomains(text: string): { domain: GoalDomain; score: number }[] {
  const normalized = (text || "").toLowerCase().trim();
  if (!normalized) return [];

  const results: { domain: GoalDomain; score: number }[] = [];

  (Object.keys(DOMAIN_KEYWORDS) as Exclude<GoalDomain, "general">[]).forEach((domain) => {
    let score = 0;
    for (const kw of DOMAIN_KEYWORDS[domain]) {
      if (matchesKeyword(normalized, kw)) {
        // Multi-word exact phrases carry extra weight
        score += kw.includes(" ") ? 2 : 1;
      }
    }
    if (score > 0) {
      results.push({ domain, score });
    }
  });

  return results.sort((a, b) => b.score - a.score);
}

/**
 * Classifies a 90-day focus objective into a clear, user-facing domain.
 * Respects an explicit baseline category when appropriate, while also
 * dynamically inferring from user keywords ("study" -> academics, "run" -> athletics, etc.).
 */
export function classifyGoalDomain(text: string, fallbackCategory?: string): GoalDomain {
  const scored = scoreGoalDomains(text);
  if (scored.length > 0) {
    return scored[0].domain;
  }

  const normalizedCat = (fallbackCategory || "").toLowerCase().trim();
  if (normalizedCat === "athletic" || normalizedCat === "athletics") return "athletics";
  if (normalizedCat === "academics" || normalizedCat === "academic") return "academics";
  if (normalizedCat === "engineering") return "engineering";
  if (normalizedCat === "intellectual") return "intellectual";
  if (normalizedCat === "financial") return "financial";
  if (normalizedCat === "career") return "career";
  if (normalizedCat === "health") return "health";

  return "general";
}

/**
 * Returns tailored daily Focus step suggestions matching the user's goal text or domain.
 */
export function getFocusSuggestionsForGoal(goal: string, fallbackCategory?: string): string[] {
  const domain = classifyGoalDomain(goal, fallbackCategory);
  return TAILORED_FOCUS_SUGGESTIONS[domain] ?? TAILORED_FOCUS_SUGGESTIONS.general;
}

const NEW_TASK_FOCUS_PRESETS: Record<"fitness" | "study" | "work" | "reading" | "default", string[]> = {
  fitness: ["30m run", "Strength session", "Mobility flow", "Hit step goal"],
  study: ["Review 1 chapter", "20 practice questions", "Summarize notes", "Timed mock drill"],
  work: ["Ship 1 feature", "Fix top bug", "Draft spec", "Deep work · 45m"],
  reading: ["Read 20 pages", "Write 5 takeaways", "Study 1 lesson", "Finish 1 chapter"],
  default: ["30m deep work", "Finish 1 key step", "Clear 1 blocker", "Plan next milestone"],
};

const NEW_TASK_ROUTINE_PRESETS = [
  "10m walk",
  "Read 10 pages",
  "Stretch 5m",
  "Plan tomorrow",
];

/**
 * Returns 4 tap-to-fill preset chips for the blank "New Task" input.
 */
export function getTaskPresetsForGoal(
  role: "focus" | "routine",
  goal?: string | null,
  fallbackCategory?: string,
): string[] {
  if (role === "routine") {
    return NEW_TASK_ROUTINE_PRESETS;
  }
  const domain = classifyGoalDomain(goal ?? "", fallbackCategory);
  if (domain === "athletics" || domain === "health") return NEW_TASK_FOCUS_PRESETS.fitness;
  if (domain === "academics") return NEW_TASK_FOCUS_PRESETS.study;
  if (domain === "engineering" || domain === "career") return NEW_TASK_FOCUS_PRESETS.work;
  if (domain === "intellectual") return NEW_TASK_FOCUS_PRESETS.reading;
  return NEW_TASK_FOCUS_PRESETS.default;
}

const STARTER_ROUTINES_BY_DOMAIN: Record<GoalDomain, string[]> = {
  athletics: ["10m warm-up walk", "Log run", "Stretch calves"],
  academics: ["15m recall review", "Log study block", "Prep tomorrow's notes"],
  engineering: ["15m deep work", "Ship 1 small commit", "Plan tomorrow's top task"],
  intellectual: ["Read 10 pages", "Write 3 takeaways", "Review highlights"],
  financial: ["Log today's spend", "Check budget", "Skip 1 impulse buy"],
  career: ["15m focused block", "Send 1 follow-up", "Plan tomorrow's #1"],
  health: ["10m walk", "Drink 2L water", "Stretch 5m"],
  general: ["10m walk", "Read 10 pages", "Plan tomorrow"],
};

/**
 * Returns 3 goal-matched 1-tap starter routines for an empty Day-0 Routines card.
 */
export function getStarterRoutinesForGoal(
  goal?: string | null,
  fallbackCategory?: string,
): string[] {
  const domain = classifyGoalDomain(goal ?? "", fallbackCategory);
  return STARTER_ROUTINES_BY_DOMAIN[domain] ?? STARTER_ROUTINES_BY_DOMAIN.general;
}

/**
 * Returns tailored supportive routine options matching the user's goal text or selected baseline.
 */
export function getTailoredRoutines(goal: string, fallbackCategory?: string): string[] {
  const domain = classifyGoalDomain(goal, fallbackCategory);
  return TAILORED_ROUTINES[domain] ?? TAILORED_ROUTINES.general;
}

/**
 * Returns domain-aware post-action fact copy for Stage 3 -> Stage 4 interstitial.
 */
export function getDomainInterstitialFact(goal: string, fallbackCategory?: string): DomainInterstitialCopy {
  const domain = classifyGoalDomain(goal, fallbackCategory);
  return DOMAIN_INTERSTITIAL_COPY[domain] ?? DOMAIN_INTERSTITIAL_COPY.general;
}

/**
 * Smart multi-objective detector.
 * Never flags curated baselines or cohesive single-domain statements (e.g., "Study biology and pass midterm").
 * Only flags when genuine competing clauses exist across multiple unrelated pursuits or explicit multi-item punctuation.
 */
export function detectMultipleObjectives(goal: string): boolean {
  const trimmed = (goal || "").trim();
  if (!trimmed) return false;

  // Never flag a selected curated baseline
  if (PROVEN_BASELINES.some((b) => b.text.toLowerCase() === trimmed.toLowerCase())) {
    return false;
  }

  // Explicit multi-goal structure: semicolons, newlines, numbered items, explicit "also ... / plus ..."
  if (/[;\n]/.test(trimmed) || /(?:^|\s)\d+\.\s+\w+.*\d+\./.test(trimmed)) {
    return true;
  }
  if (/\b(also|additionally|secondly)\b/i.test(trimmed)) {
    return true;
  }

  // Comma-separated list with 2+ distinct clauses (e.g., "learn guitar, run 5k, save money")
  if ((trimmed.match(/,/g) || []).length >= 2) {
    return true;
  }

  // "X and Y" / "X & Y" / "X + Y" only counts as multi-goal if X and Y belong to different domains
  const splitParts = trimmed.split(/\s+(?:and|&|\+)\s+|\s*,\s*/i).map((p) => p.trim()).filter(Boolean);
  if (splitParts.length >= 2) {
    const distinctDomains = new Set<GoalDomain>();
    for (const part of splitParts) {
      const partDomains = scoreGoalDomains(part);
      if (partDomains.length > 0) {
        distinctDomains.add(partDomains[0].domain);
      }
    }
    if (distinctDomains.size >= 2) {
      return true;
    }
  }

  return false;
}
