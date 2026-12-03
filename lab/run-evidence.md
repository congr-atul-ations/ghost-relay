# Ghost Relay workshop evidence

These abbreviated records are synthetic examples from a training copy of Ghost Relay. Account names, execution IDs, commits, and permissions are exercise data. Use the corresponding live execution if the workshop has a sandbox.

## E1 — Checkout and PR status

| Observation | Manual run `relay-101` | Push run `relay-102` |
| --- | --- | --- |
| Trigger or initiator | Manual | Main publish |
| GitHub delivery | — | Accepted, `refs/heads/main`, SHA `76c90a1` |
| Trigger conditions | — | Matched push to `main` |
| Resolved build type | Branch | Branch |
| Resolved branch | `main` | Empty |
| Initialization | Checked out `76c90a1` | `fatal: couldn't find remote ref refs/heads/null` |

PR 18 targeted `main`. The training connector cloned the PR successfully and its first API lookup returned 200. Writing `ghost-relay/verify` returned 403. A burst of independent PR lookups returned 429 with `Retry-After: 60`.

## E2 — Test report and test selection

```text
Execution: relay-104
Run step exit: 0
Node tests: 6 passed, 0 failed
Workspace listing: reports/unit.xml
JUnit collector: 0 matched files
Tests view: no results
```

The following records come from a separate, supported Jest adaptation of the same test cases in the training tenant.

| Event or run | Target | Observation |
| --- | --- | --- |
| Initial branch run | `main` | Full suite and reports present |
| PR 18 opened | `main` | Full suite, call graph recorded |
| PR 18 merged | `main` | GitHub delivery accepted, matching Harness trigger event absent |
| PR 19 opened, changes board layout logic | `main` | Full suite, reports present, no selection recorded |

## E3 — Image build and publish

| Record | Evidence |
| --- | --- |
| `relay-201` | Hosted runner `linux/amd64`, image build `linux/arm64`, smoke test attempted to start the container, `exec format error` |
| `relay-202` | Image build succeeded, expected `linux/arm64`, smoke test passed, registry login accepted, push denied |
| `relay-203` | Main pipeline started as `relay-automation`, Verify and package succeeded, `Release_Audit` returned `Forbidden: execute pipeline` |
| `relay-204` | Build client requested `tcp://localhost:2375` at `10:44:17`, daemon reported `API listen on [::]:2375` at `10:44:19` |

```text
Release switchboard
  image repository: registry.relay.example/training/ghost-relay
  candidate tag: hrns-sha-76c90a1
  candidate digest: [publisher has not returned a digest]
  expected consumer: Release_Audit
  neighboring repository: registry.relay.example/training/another-game
```

## E4 — Identities and exposure drill

| Subject | Evidence |
| --- | --- |
| `relay-registry` connector | Resolves project secret `relay-registry-a` |
| Registry identity `relay-ci-a` | Pull on `training/ghost-relay` |
| Registry identity `relay-ci-b` | Pull and push on `training/ghost-relay` |
| Both registry identities | No access to `training/another-game` |
| `relay-automation` | Can execute `Ghost_Relay_CI` and view `Release_Audit` |
| `relay-contributors` | Can execute verification and cannot use the publishing credential |

In an isolated drill, `relay-205` recorded a shell trace with a disposable token and saved the trace as an artifact. The secret manager audit has no subsequent rotation event. No secret values are included in this exercise.

## E5 — Template and governance change

| Consumer | Template | Inputs observed |
| --- | --- | --- |
| `Ghost_Relay_CI` | `verify-v1` | `node_image`, `target_platform` |
| `Ghost_Relay_Accessibility` | `verify-v1` | `node_image`, `target_platform` |
| Canary verification | `verify-v2` | Validation requests an extra required `cache_namespace` |

The policy team requires any publish step to use the approved training image repository. The Platform team needs evidence for both a passing and a rejected pipeline evaluation, plus a record of which template version a consumer used.

## E6 — Build infrastructure incidents

| Execution | Evidence |
| --- | --- |
| `relay-301` | Task asks for selector `relay-k8s-east`. Delegate is connected and tagged `relay-k8s`, `east`. Eligible Delegates: 0. |
| `relay-302` | Pod Pending. Requested CPU: 6. Event: `0/3 nodes are available: 3 Insufficient cpu`. No step logs. |
| `relay-303` | Connector test from Delegate passed. Pod is Running. Registry DNS resolves inside the build container. Pull fails with `x509: certificate signed by unknown authority`. |
| `relay-304` | Build step exits 127 for `skopeo`. Delegate inventory lists `skopeo`. |
| `relay-305` | Delegate task exits 127 for `jq`. CI step image inventory lists `jq`. |

## E7 — Cold builds, warm builds, and queue time

| Run | Queue | Provision | Install | Build and smoke test |
| --- | ---: | ---: | ---: | ---: |
| Cold Linux ARM64 target | 8s | 30s | 54s | 29s |
| Warm Linux ARM64 target | 9s | 31s | 8s | 27s |
| Second matrix cell | 46s | 34s | 52s | 31s |
| Warm runner after lockfile change | 8s | 30s | 55s | 30s |

The reports use `relay-node24-linux-arm64-19a` for the first two runs, `relay-node24-linux-amd64-19a` for the matrix cell, and `relay-node24-linux-arm64-37b` after the lockfile change. Files already attached to an earlier run include `reports/unit.xml` and a compressed image archive. The release consumer also needs an image identity bound to its source revision.

## E8 — Workshop execution records

These are synthetic records for comparing the JEXL and failure strategies. Their times are illustrative.

| Execution | Inputs | Observed events |
| --- | --- | --- |
| `relay-401` | `quick`, `none` | Grid checks generated `grid-quick.xml`, `grid-classic.xml`, and `grid-extended.xml`. Build Theme was skipped. |
| `relay-402` | `full`, `none` | Build Theme scheduled four cells. The canary message appeared once. |
| `relay-403` | `full`, `once` | Amd64 green-screen install exited 1 at `10:44:00`. Its next attempt succeeded. Build and verify ran. |
| `relay-404` | `full`, `always` | The same install exited 1 on each attempt. Build and verify never started in that cell. The pipeline ended with status Aborted. |
| `relay-405` | `full`, `none` | A grid assertion failed during Verify game. No repeated attempt for that assertion was recorded and Build Theme did not start. |

## E9 — Leaderboard release incidents

Each record below describes a separate synthetic run of the arcade image or source contract. Inspect the available evidence before proposing a fix.

| Run | Evidence |
| --- | --- |
| `relay-501` | Fresh database: readiness 200, score submission 201. From v1: startup exits after the migration. Fixture had one in-progress Extended round. |
| `relay-502` | HTML, JS and CSS all returned 200. Score creation was 201. After container replacement the leaderboard was empty. The first run mounted `relay-state`, and the replacement mounted `relay-state-new`. |
| `relay-503` | The API Background Step showed a running process. The readiness probe requested `127.0.0.1:18080`. The previous step logged a published host port of `18081`. |
| `relay-504` | Browser retried the same submission after a timeout. Both calls returned a successful status. The leaderboard contained two records for the same ranked round. |
| `relay-505` | A manual `main` run produced a tested image but no digest output. The GitHub push run populated the digest. Release audit accepted the tag but resolved it to a different image. |
