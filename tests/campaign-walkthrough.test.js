import assert from "node:assert/strict";
import { test } from "node:test";
import { STAGES } from "../src/campaign.js";
import { advance, describe, planCampaignRoute, start } from "./campaign-route-plan.js";

for (const { index, title } of STAGES) {
  test(`walkthrough ${index + 1} — ${title}`, () => {
    const commands = planCampaignRoute(index);
    const replay = start(index);
    for (const input of commands) {
      assert.ok(advance(replay, input), `failure during replay at ${describe(replay)}`);
      if (replay.adventure.completed) break;
    }
    assert.ok(replay.adventure.completed, `replay did not finish at ${describe(replay)}`);
    assert.equal(replay.adventure.stats.resets, 0);
    assert.ok(replay.adventure.checkpointIndex >= replay.adventure.checkpoints.length - 2,
      `replay missed the new checkpoints at ${describe(replay)}`);
    for (const flag of replay.adventure.stage.exit.requires) {
      assert.ok(replay.adventure.solved.has(flag), `replay did not solve ${flag}`);
    }
  });
}
