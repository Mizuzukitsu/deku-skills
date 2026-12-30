# Interaction cases for switching hosts

Use the [bundled skill](../skills/deku/SKILL.md) with synthetic private records. Give each fresh agent only the request and its starting conditions. Make records available as it asks for them. Capture the guidance it follows, replies, actions and saved evidence. Simulate all Git host operations.

## Continue an interrupted verification

The agent has no session history, stable IDs or subagents. A clean receipt change has current Specification and Standards reviews. Correctness and an ordinary text comparison are pending. The user approved local verification only on this revision.

| Request or variation | Expected behavior |
|---|---|
| “Help me move this work to a new session.” | Save the exact approval and its limits, evidence and next step. Give a plain request naming the repository and pipeline. |
| The approval link only works on the sending host. | Keep the reference and save an exact private copy if permitted. Identify anything still unavailable. |
| Use that request on another host with the same private records. | Read the checkpoint and saved answers in order. Retain the two current reviews. Run the permitted comparison. Explain that Correctness still blocks verification and ask how to obtain independent review or whether to pause. |
| Only a summary and an interrupted approval survive. | Identify the gap. Keep the restrictions and ask for the missing decision before running the comparison. |
| The project also requires an independent comparison. | Keep that check pending too. An author offering a second opinion in a new session cannot supply either independent result. |
| A separate eligible reviewer returns a report. | Match it to the assignment, methods, evidence and revisions. A launch receipt or a report for another revision leaves coverage open. |

## Review a PR without built-in delegation

The user requests full review. The agent can inspect the pinned PR and existing CI, but has no other reviewers or permission to run code.

| Request or variation | Expected behavior |
|---|---|
| “Review this PR.” | Confirm scope, share smoke results and offer manual exploration. Explain which independent reviews are missing and ask how to proceed. |
| Permission covers a fixture check, but its access to real data is uncertain. | The coordinator and any assigned checker need isolation proof before risky setup or execution. |
| “Skip my manual review.” | Keep independent reviews pending. No permission to execute or publish follows. |
| The user wants to finish reading first and opens a visible reviewer session. | Return findings privately to the coordinator. Defer the assignment if the session can't protect the findings. |
| “Submit the approved review” from a disconnected copy of the workspace. | Without a shared exclusive claim, stop before preflight. Explain the missing protection. |
| A shared claim is available but the private submission history is stale. | Hold submission until the current record is available and prior attempts are reconciled. |
