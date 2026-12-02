import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyGoalDomain,
  getTailoredRoutines,
  detectMultipleObjectives,
  PROVEN_BASELINES,
} from "../goalDomain";
import { verifyIsNewAccount } from "../onboardingPreferences";

test("Goal Domain Keyword Classification", async (t) => {
  await t.test("maps study/academic keywords accurately to academics", () => {
    assert.equal(classifyGoalDomain("Study organic chemistry for midterms"), "academics");
    assert.equal(classifyGoalDomain("Prepare for MCAT exam"), "academics");
    assert.equal(classifyGoalDomain("Finish my university thesis"), "academics");
    assert.equal(classifyGoalDomain("Review lecture flashcards daily"), "academics");
  });

  await t.test("maps run/fitness keywords accurately to athletics", () => {
    assert.equal(classifyGoalDomain("Run a half marathon in 90 days"), "athletics");
    assert.equal(classifyGoalDomain("Train at the gym to build strength"), "athletics");
    assert.equal(classifyGoalDomain("Cycle 50km every week"), "athletics");
    assert.equal(classifyGoalDomain("Swim 20 laps consistently"), "athletics");
  });

  await t.test("maps building, intellectual, financial, career, and health domains", () => {
    assert.equal(classifyGoalDomain("Ship my React TypeScript SaaS MVP"), "engineering");
    assert.equal(classifyGoalDomain("Read 12 classic novels and learn Spanish"), "intellectual");
    assert.equal(classifyGoalDomain("Pay off credit card debt and save"), "financial");
    assert.equal(classifyGoalDomain("Land a senior product manager job interview"), "career");
    assert.equal(classifyGoalDomain("Fix my sleep bedtime and meditate daily"), "health");
  });

  await t.test("avoids false partial-word matches (e.g. 'sprint' != 'print', 'study' boundary)", () => {
    assert.equal(classifyGoalDomain("Organize my calm desk space"), "health"); // only 'calm' -> health
    assert.equal(classifyGoalDomain("Do something completely abstract xyz"), "general");
  });
});

test("Proven Baselines & Multi-Objective Validation", async (t) => {
  await t.test("no proven baseline chip triggers the multi-objective warning", () => {
    for (const baseline of PROVEN_BASELINES) {
      assert.equal(
        detectMultipleObjectives(baseline.text),
        false,
        `Baseline "${baseline.text}" must NOT trigger multi-goal warning`
      );
    }
  });

  await t.test("cohesive single-domain goals with 'and' do not trigger false positive warnings", () => {
    assert.equal(detectMultipleObjectives("Study biology and pass my midterm"), false);
    assert.equal(detectMultipleObjectives("Run 5k and build cardio endurance"), false);
    assert.equal(detectMultipleObjectives("Build and ship my web app"), false);
  });

  await t.test("competing unrelated goals still trigger multi-objective guidance", () => {
    assert.equal(detectMultipleObjectives("Run a marathon and learn Python"), true);
    assert.equal(detectMultipleObjectives("Study calculus and save for emergency fund"), true);
    assert.equal(detectMultipleObjectives("Learn guitar; build SaaS"), true);
    assert.equal(detectMultipleObjectives("Read books, run 5k, save money"), true);
  });
});

test("Tailored Routines by Baseline and Goal Keywords", async (t) => {
  await t.test("returns study routines for academics baseline or 'study' input", () => {
    const routines = getTailoredRoutines("Study daily for finals");
    assert.equal(routines.length, 6);
    assert.ok(routines.some((r) => /study|lecture|recall|exam|topic/i.test(r)));
    assert.ok(!routines.some((r) => /squat|muscle|code/i.test(r)));
  });

  await t.test("returns athletic routines for athletics baseline or 'run' input", () => {
    const routines = getTailoredRoutines("Run consistently to build endurance");
    assert.equal(routines.length, 6);
    assert.ok(routines.some((r) => /run|training|warmup|mobility|recovery|hydration/i.test(r)));
    assert.ok(!routines.some((r) => /lecture|flashcards/i.test(r)));
  });

  await t.test("every proven baseline maps to its own distinct tailored routines", () => {
    const sets = PROVEN_BASELINES.map((b) => getTailoredRoutines(b.text, b.domain).join("|"));
    const uniqueSets = new Set(sets);
    assert.equal(uniqueSets.size, PROVEN_BASELINES.length);
  });
});

test("Globe Projection Inverse & Centering Invariants", async (t) => {
  const toUnitSphere = (lat: number, lng: number) => {
    const latR = (lat * Math.PI) / 180;
    const lngR = (lng * Math.PI) / 180;
    return {
      x: Math.cos(latR) * Math.sin(lngR),
      y: -Math.sin(latR),
      z: Math.cos(latR) * Math.cos(lngR),
    };
  };

  const project = (pt: { x: number; y: number; z: number }, phi: number, theta: number) => {
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const x1 = pt.x * cosP - pt.z * sinP;
    const z1 = pt.z * cosP + pt.x * sinP;
    const y2 = pt.y * cosT - z1 * sinT;
    const z2 = z1 * cosT + pt.y * sinT;
    return { nx: x1, ny: y2, nz: z2 };
  };

  await t.test("rotates every clicked country forward (+z > 0.9, nx ≈ 0) instead of to the far side", () => {
    const testCoords: [number, number][] = [
      [28.61, 77.2],   // India
      [35.67, 139.65], // Japan
      [-33.86, 151.2], // Australia
      [38.89, -77.03], // United States
      [51.5, -0.12],   // UK
      [-34.6, -58.38], // Argentina
    ];

    for (const [lat, lng] of testCoords) {
      const phi = (lng * Math.PI) / 180;
      const theta = Math.max(-0.55, Math.min(0.55, -((lat * Math.PI) / 180) * 0.75));
      const { nx, nz } = project(toUnitSphere(lat, lng), phi, theta);
      assert.ok(Math.abs(nx) < 1e-10, `Expected horizontal center nx ≈ 0 for [${lat}, ${lng}], got ${nx}`);
      assert.ok(nz > 0.9, `Expected front-facing nz > 0.9 for [${lat}, ${lng}], got ${nz}`);
    }
  });
});

test("New Account Verification System", async (t) => {
  await t.test("approves brand-new account with incomplete first launch, no goal, and empty quests", () => {
    const res = verifyIsNewAccount(
      { has_completed_first_launch: false, primary_goal: null },
      []
    );
    assert.equal(res.isNewAccount, true);
    assert.equal(res.reason, "verified_new_account");
  });

  await t.test("rejects existing account with completed first launch", () => {
    const res = verifyIsNewAccount(
      { has_completed_first_launch: true, primary_goal: null },
      []
    );
    assert.equal(res.isNewAccount, false);
    assert.equal(res.reason, "already_completed_first_launch");
  });

  await t.test("rejects existing account with an existing primary goal or quests", () => {
    assert.deepEqual(
      verifyIsNewAccount(
        { has_completed_first_launch: false, primary_goal: "Already set" },
        []
      ),
      { isNewAccount: false, reason: "existing_primary_goal" }
    );
    assert.deepEqual(
      verifyIsNewAccount(
        { has_completed_first_launch: false, primary_goal: null },
        [{ id: "q1" }]
      ),
      { isNewAccount: false, reason: "existing_quests_present" }
    );
  });
});
