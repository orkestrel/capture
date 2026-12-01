# Freshness

Which primary freshness classification and recovery command a frame receives from its observed mismatch findings.

## Reading

- A row fires when every declared condition matches the observed finding flags on a frame.
- `status` is the single primary classification selected by precedence across `CAPTURE_STATUS_PRECEDENCE` and `current`.
- `recovery` is `capture` when a frames run clears the classification and `absent` otherwise.

## Axes

| column      | part      | from                                                  |
| ----------- | --------- | ----------------------------------------------------- |
| duplicate   | condition | whether `duplicate` appears in the frame findings     |
| orphan      | condition | whether `orphan` appears in the frame findings        |
| missing     | condition | whether `missing` appears in the frame findings       |
| unstamped   | condition | whether `unstamped` appears in the frame findings     |
| staleShared | condition | whether `stale-shared` appears in the frame findings  |
| staleOwn    | condition | whether `stale-own` appears in the frame findings     |
| status      | outcome   | `resolveCaptureStatus` return classification          |
| recovery    | outcome   | `CAPTURE_STATUS_RECOVERIES` entry mapped for `status` |

## Rules

| id          | duplicate | orphan | missing | unstamped | staleShared | staleOwn | status       | recovery | why                                                                                     | state | today |
| ----------- | --------- | ------ | ------- | --------- | ----------- | -------- | ------------ | -------- | --------------------------------------------------------------------------------------- | ----- | ----- |
| freshness-1 | true      |        |         |           |             |          | duplicate    | absent   | Duplicate output takes highest precedence and no frames run removes it.                 | holds |       |
| freshness-2 | false     | true   |         |           |             |          | orphan       | absent   | An orphan finding ranks second after duplicate and no frames run removes it.            | holds |       |
| freshness-3 | false     | false  | true    |           |             |          | missing      | capture  | A missing finding ranks third after duplicate and orphan and clears on a frames run.    | holds |       |
| freshness-4 | false     | false  | false   | true      |             |          | unstamped    | capture  | An unstamped finding ranks fourth and clears on a frames run.                           | holds |       |
| freshness-5 | false     | false  | false   | false     | true        |          | stale-shared | capture  | A stale-shared finding ranks fifth and clears on a frames run.                          | holds |       |
| freshness-6 | false     | false  | false   | false     | false       | true     | stale-own    | capture  | A stale-own finding ranks sixth when no higher finding is present and clears on frames. | holds |       |
| freshness-7 | false     | false  | false   | false     | false       | false    | current      | absent   | No mismatch findings classify the frame as current with absent recovery command.        | holds |       |
