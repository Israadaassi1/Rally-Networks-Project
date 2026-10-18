# Fallback plan — when live demos misbehave

Live networking in front of a jury fails in boring, predictable ways:
Wi-Fi hiccups, a VM didn't wake up right, the hotspot drops. Plan for it
in advance so a glitch costs 30 seconds, not the grade.

## Before the day

- [ ] **Record a full backup run** of the entire demo (server start → all
      7 curl scenarios → the MITM attack → Wireshark reveal) a day or two
      before presenting, start to finish, no edits. If live networking
      fails mid-presentation, this is what you switch to — say so
      out loud ("let's switch to the recorded run, same machines, same
      commands") rather than pretending nothing happened.
- [ ] **Take VM snapshots** right after the infra gate is confirmed working
      (ping matrix all green) — `VBoxManage snapshot <vm> take
      "working-baseline"`. If something gets misconfigured during a dry
      run, you can revert in under a minute instead of re-debugging live.
- [ ] **Pre-type every terminal command** into a text file or shell history
      you can arrow-up through, rather than typing from memory in front of
      the jury. Typos under pressure are the most common live-demo failure
      that has nothing to do with the actual project.
- [ ] **Charge the hotspot phone and bring a cable.** A hotspot that dies
      mid-MITM-demo is the single highest-stakes failure point — it's the
      one block that can't be faked with a video believably, because the
      jury is watching for the live capture specifically.
- [ ] **Screenshot everything in `docs/screenshot-checklist.md` on a dry
      run**, not just the real presentation — if the live run fails
      entirely, the screenshots plus the recorded video are still a
      complete, gradable artifact.

## During the presentation

- **One glitch, one recovery attempt, then switch.** If a command fails,
  try it once more calmly. If it fails twice, say "we'll switch to the
  backup recording for this part" and move on — don't burn the clock
  debugging live.
- **Never let the person debugging also be the one talking.** If live
  recovery is needed, whoever isn't driving the keyboard keeps narrating
  to the jury so the silence doesn't read as the project not working.
- **The dashboard is not the fallback for a failed network.** If `intnet`
  or the hotspot is down, the dashboard has nothing real to show either
  (it proxies to the same server) — the recorded video is the only valid
  fallback for a networking failure, not a UI that happens to still
  render.

## After a failure, if asked

Be straightforward: "this exact thing worked in our dry run [N] hours ago
— here's the recording" is a stronger answer than hiding the failure. A
jury grading a *networking* course expects to see that real networks are
occasionally flaky, and that you have a plan for it.
