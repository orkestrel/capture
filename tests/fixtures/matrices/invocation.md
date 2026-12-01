# Invocation

How `CaptureInvocation` transitions between ownership and execution states across prepare, publish, spawn, complete, interrupt, and release events.

## Reading

- A row fires when `from`, `event`, and `unconfirmed` match the invocation state and guard.
- `to` is the state the invocation occupies after the event settles.
- `outcome` is `allowed` when the operation completes cleanly or `refused` when it throws or blocks.

## Axes

| column      | part      | from                                                           |
| ----------- | --------- | -------------------------------------------------------------- |
| from        | condition | invocation lifecycle state prior to the event                  |
| event       | condition | invocation method or signal event applied                      |
| unconfirmed | condition | whether `#unconfirmed.size > 0` during `release`               |
| to          | outcome   | invocation lifecycle state after the event                     |
| outcome     | outcome   | `allowed` on completion or `refused` when the operation throws |

## Rules

| id            | from        | event     | unconfirmed | to          | outcome | why                                                                            | state | today |
| ------------- | ----------- | --------- | ----------- | ----------- | ------- | ------------------------------------------------------------------------------ | ----- | ----- |
| invocation-1  | idle        | prepare   |             | claimed     | allowed | Claiming ownership moves an idle invocation to claimed.                        | holds |       |
| invocation-2  | idle        | publish   |             | claimed     | allowed | Publishing a request claims ownership and moves idle to claimed.               | holds |       |
| invocation-3  | idle        | spawn     |             | running     | allowed | Spawning a child enters running while the signal is active.                    | holds |       |
| invocation-4  | idle        | complete  |             | idle        | refused | Completing has no effect before a child runs.                                  | holds |       |
| invocation-5  | idle        | interrupt |             | interrupted | allowed | Receiving an interrupt signal moves idle to interrupted.                       | holds |       |
| invocation-6  | idle        | release   | false       | released    | allowed | Releasing an idle invocation transitions directly to released.                 | holds |       |
| invocation-7  | idle        | release   | true        | idle        | refused | Unconfirmed children cannot exist in idle, so release refuses that guard.      | holds |       |
| invocation-8  | claimed     | prepare   |             | claimed     | allowed | Re-preparing a claimed invocation retains its existing lease.                  | holds |       |
| invocation-9  | claimed     | publish   |             | claimed     | allowed | Publishing from claimed updates the request atomically and stays claimed.      | holds |       |
| invocation-10 | claimed     | spawn     |             | running     | allowed | Spawning from claimed enters running with an active child.                     | holds |       |
| invocation-11 | claimed     | complete  |             | claimed     | refused | Completing without an active child leaves claimed unchanged.                   | holds |       |
| invocation-12 | claimed     | interrupt |             | interrupted | allowed | Receiving an interrupt signal moves claimed to interrupted.                    | holds |       |
| invocation-13 | claimed     | release   | false       | released    | allowed | Releasing a claimed invocation with no unconfirmed children moves to released. | holds |       |
| invocation-14 | claimed     | release   | true        | retained    | refused | Unconfirmed children retain the marker and move claimed to retained.           | holds |       |
| invocation-15 | running     | prepare   |             | running     | allowed | Preparing while running keeps the active lease and stays running.              | holds |       |
| invocation-16 | running     | publish   |             | running     | allowed | Publishing while running updates the request and stays running.                | holds |       |
| invocation-17 | running     | spawn     |             | running     | allowed | Spawning another child keeps the invocation in running.                        | holds |       |
| invocation-18 | running     | complete  |             | claimed     | allowed | Child exit and drain returns running to claimed.                               | holds |       |
| invocation-19 | running     | interrupt |             | interrupted | allowed | Receiving an interrupt signal moves running to interrupted.                    | holds |       |
| invocation-20 | running     | release   | false       | released    | allowed | Stopping every child during release moves running to released.                 | holds |       |
| invocation-21 | running     | release   | true        | retained    | refused | An unconfirmed child during release retains the marker and moves to retained.  | holds |       |
| invocation-22 | interrupted | prepare   |             | interrupted | allowed | Preparing after interruption keeps the interrupted state.                      | holds |       |
| invocation-23 | interrupted | publish   |             | interrupted | allowed | Publishing after interruption keeps the interrupted state.                     | holds |       |
| invocation-24 | interrupted | spawn     |             | interrupted | refused | Spawning after interruption throws because the abort signal is set.            | holds |       |
| invocation-25 | interrupted | complete  |             | interrupted | refused | Completing after interruption leaves the invocation interrupted.               | holds |       |
| invocation-26 | interrupted | interrupt |             | interrupted | allowed | A repeated interrupt signal is idempotent on interrupted.                      | holds |       |
| invocation-27 | interrupted | release   | false       | released    | allowed | Releasing an interrupted invocation with no unconfirmed child moves released.  | holds |       |
| invocation-28 | interrupted | release   | true        | retained    | refused | Releasing an interrupted invocation with an unconfirmed child moves retained.  | holds |       |
| invocation-29 | retained    | prepare   |             | retained    | refused | Retained ownership blocks re-preparing until unconfirmed children stop.        | holds |       |
| invocation-30 | retained    | publish   |             | retained    | refused | Retained ownership blocks publishing until unconfirmed children stop.          | holds |       |
| invocation-31 | retained    | spawn     |             | retained    | refused | Retained ownership blocks spawning until unconfirmed children stop.            | holds |       |
| invocation-32 | retained    | complete  |             | retained    | refused | Completing has no effect while retained awaits release retry.                  | holds |       |
| invocation-33 | retained    | interrupt |             | interrupted | allowed | Receiving an interrupt signal moves retained to interrupted.                   | holds |       |
| invocation-34 | retained    | release   | false       | released    | allowed | Retrying release after unconfirmed children stop moves retained to released.   | holds |       |
| invocation-35 | retained    | release   | true        | retained    | refused | Retrying release while children stay unconfirmed keeps retained.               | holds |       |
| invocation-36 | released    | prepare   |             | released    | refused | Terminal released state refuses further prepare transitions.                   | holds |       |
| invocation-37 | released    | publish   |             | released    | refused | Terminal released state refuses further publish transitions.                   | holds |       |
| invocation-38 | released    | spawn     |             | released    | refused | Terminal released state refuses further spawn transitions.                     | holds |       |
| invocation-39 | released    | complete  |             | released    | refused | Terminal released state refuses further complete transitions.                  | holds |       |
| invocation-40 | released    | interrupt |             | released    | refused | Terminal released state refuses further interrupt transitions.                 | holds |       |
| invocation-41 | released    | release   |             | released    | refused | Terminal released state stays released on repeated release.                    | holds |       |
