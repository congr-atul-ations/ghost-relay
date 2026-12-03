# Ghost Relay

**Ghost Relay** is a ’90s arcade-style memory game. Recover six, eight, or ten pairs on the Quick, Classic, and Extended grids. Practice keeps a personal best in the browser. A ranked game records a replay and lets you save the resulting score to a leaderboard shared by everyone using the same arcade instance.

[Start the 60-minute Harness CI lab](#harness-ci-lab--ship-a-ghost-relay-update).

## Play in development

Use Node.js 24 and npm.

```sh
npm ci
npm test
npm start
```

In another terminal, start Vite and open the address it prints.

```sh
npm run dev
```

Vite proxies `/api` to the Node server on port 8080. The server creates `data/ghost-relay.db` on first start. Run `npm run build` followed by `npm start` to serve the compiled app and API from one origin.

## Change the theme

Set `activeTheme` in [src/theme.js](src/theme.js) to `original`, `deep-sea`,
`green-screen`, or `desert-run`. The build applies that theme to the page and
sets the matching mobile browser color. Rebuild the container to ship the change.

For a one-off build, set `GHOST_RELAY_THEME` instead. The workshop matrix uses this input so each build can select its own theme from the same checkout.

```sh
GHOST_RELAY_THEME=desert-run npm run build
```

## Build and verify the container

```sh
docker build --pull --progress=plain -t ghost-relay:local .
./scripts/smoke-image.sh ghost-relay:local
docker volume create ghost-relay-data
docker run --rm --read-only -p 127.0.0.1:8080:8080 \
  --mount type=volume,src=ghost-relay-data,dst=/data ghost-relay:local
```

Open http://127.0.0.1:8080. The image runs one non-root Node process. It serves the Vite assets and JSON API while SQLite reads and writes `/data/ghost-relay.db` on the named volume. The smoke test checks HTML and assets, creates and submits a ranked game, replaces the container, and checks the score again on the same volume. It creates and cleans up its own volume.

### Why the backend and database exist

| Player need | App behavior | CI evidence |
| --- | --- | --- |
| Compare rounds on different devices | The API issues a ranked round and records its board. SQLite keeps separate top-ten lists per grid. | Start a game, finish it, and retrieve its score over HTTP. |
| Save a score safely when the connection is unreliable | The API replays the moves and computes the score. Repeated submission of the same score for the same round returns the stored result. | An incomplete replay is rejected and a duplicate submission leaves one entry. |
| Keep scores through releases | Startup migrates SQLite transactionally before listening. A named volume outlives the container. | Upgrade a seeded v1 database, reject a newer schema, and replace the image container while keeping the volume. |

The ranked board is for casual play. The browser receives its deck, so automated players can solve it. The current deployment is one arcade instance per SQLite volume. Keep the database and SQLite WAL files together. The API boundary and the database migrations give the next CD session a place to introduce a separate frontend, backend, and shared database without changing the player flow.

| Endpoint | Purpose |
| --- | --- |
| `GET /health/live` | Report that the HTTP process is responding. |
| `GET /health/ready` | Confirm the database is readable at the expected schema. |
| `POST /api/rounds` | Open a ranked round for a grid. |
| `POST /api/rounds/:id/score` | Validate a completed replay and save its score. |
| `GET /api/leaderboard?mode=quick` | Read the top ten scores for one grid. |

## Save or transfer the image

```sh
docker save ghost-relay:local | gzip > ghost-relay-local.tar.gz
docker load --input ghost-relay-local.tar.gz
```

For an Apple Silicon Mac, use `--platform linux/arm64` to explicitly target the Linux VM in Docker Desktop. CI tags use the source commit SHA so each image can be traced to its source.

An image archive contains the application and migration files. Back up player data separately from the mounted SQLite database using a SQLite-aware backup or while the server is stopped.

## CI in Harness and GitHub Actions

Both pipelines run the game and API suites on Linux x86-64 runners and use QEMU to build and smoke-test the same Linux ARM64 image. Pull requests and manual runs verify the image. The publish path is gated on a push to `main`. Keep that branch protected and scope the publishing credential to the image repository.

| Concept | Harness | GitHub Actions |
| --- | --- | --- |
| YAML | [Pipeline Studio snapshot](.harness/ghost-relay-ci.yaml) | [Workflow](.github/workflows/ghost-relay-ci.yml) |
| Event | GitHub webhook triggers `PR verification` and `Main publish` | `on.pull_request` and `on.push` with `branches: [main]` |
| Source | Build stage clones via the GitHub App connector | Checkout action |
| Runner | One Harness Cloud CI stage on Linux x86-64 | One job on a GitHub-hosted Ubuntu x86-64 runner |
| Tests | Parallel game and database Run steps with separate JUnit reports | Test run with a downloadable JUnit artifact |
| Build and verify | Docker CLI and a full-stack API and persistence smoke test | Docker Buildx action with GitHub cache, then the same smoke test |
| Publish | SCM push to `main`, checked-out SHA match, project secret, and digest output variable | Push to `main`, repository secret, and digest in the execution summary |
| Image tag | `ghost-relay-hrns-sha-<commit>` | `ghost-relay-gha-sha-<commit>` |

AT-Test stores its pipeline inline. The checked-in YAML is the repository definition for this release and must be saved in the sandbox to use it there. The release uses Docker CLI steps so it can build once, smoke-test the image, and then publish that same artifact. GitHub Actions uploads the tested image archive and publishes on `main` when its Docker Hub secret is configured.


To run a CI image on an Apple Silicon Mac, sign in to Docker Hub, then run this from the checked-out commit on `main`.

```sh
commit=$(git rev-parse HEAD)
docker run --rm --platform linux/arm64 -p 127.0.0.1:8080:8080 \
  --mount type=volume,src=ghost-relay-data,dst=/data \
  "atltvri/sample-app:ghost-relay-hrns-sha-$commit"
```

Open http://127.0.0.1:8080. Use `ghost-relay-gha-sha-<commit>` to try the equivalent GitHub Actions build.

## AWS self-managed execution

The [AWS CI pipeline](.harness/ghost-relay-aws.yaml) follows one commit through two runners in the **AT-Test** Sandbox Training project. The EKS stage checks the game, SQLite upgrades, and the API. The EC2 stage builds and verifies the full application image, then exports a registry digest for a successful push to main. GitHub Actions remains a reference for comparison. This project’s current CI license rejects the native Background Step. The EKS Run step starts the API in its own test container, waits for readiness, and cleans up the temporary database. The native Background Step remains an exercise for entitled projects.

| Runtime | Job | AWS access |
| --- | --- | --- |
| EKS `ci-overview` in `us-west-2` | Per-run build pod, namespace `ci-overview-build`, delegate tag `ci-overview-eks` | Dedicated VPC, namespace-scoped Delegate service account, build pod service account token disabled |
| EC2 Docker runner, delegate tag `ci-overview-vm` | ARM64 image build and persistence smoke test | Dedicated instance with Systems Manager administration and no inbound rules |

The AWS setup uses Kubernetes connector `CI_Overview_EKS`, GitHub connector `congratulations`, and the project Docker Hub connector `atltvri`. The release step uses the project's existing `docker-access` reference, which needs write permission on the existing private `atltvri/sample-app` repository. This lab uses its own `ghost-relay-hrns-sha-*` and `ghost-relay-gha-sha-*` tag prefixes. The [PR trigger](.harness/triggers/pr-verification.yaml) verifies branches from this repository. The [main push trigger](.harness/triggers/main-publish.yaml) starts the publishing path after a merge to main. Learner drills use the [template-based workshop](.harness/ghost-relay-workshop.yaml) on the same EC2 host. Its matrix runs AMD64 and ARM64 containers on the AMD64 host. Select `workshop-drills` for manual workshop runs so intentionally failing checks are recorded against a separate commit from the release.

## Harness CI lab — Ship a Ghost Relay update

The arcade wants to ship a shared leaderboard and keep in-progress ranked rounds from a simulated private beta. Restore the required PR check, verify that the ARM64 image can upgrade the beta database, and hand the verified image digest to a downstream audit. Follow the same Ghost Relay update from source change through release and troubleshooting.

Work on a throwaway branch and use a sandbox project and registry for live changes. The checked-in Harness YAML is the Classic Pipeline Studio snapshot. If you import a copy, check its identifiers, connector, and registry destination before enabling execution. Use the [prepared run evidence](lab/run-evidence.md) for systems that the sandbox lacks. In the hour, make the small changes live or locally and draft larger platform configurations against the evidence. The sandbox path lets you validate those proposals with real runs when the dependencies are available.

For each step, capture the **symptom, observed evidence, proposed or applied change, and acceptance check**. Label whether each result came from a real run, the prepared records, or a proposal.

### 1. Establish the baseline · 00–05

1. Run [the local commands above](#play-in-development). Start a Quick ranked game, save a score, and open the leaderboard from another browser session. Try practice mode too. Identify the state kept by the browser and the state shared through SQLite. For a short PR change, choose a small display improvement and add or update a check for it.
2. Compare the [GitHub Actions workflow](.github/workflows/ghost-relay-ci.yml) and [Harness pipeline](.harness/ghost-relay-ci.yaml). Identify the Pipeline, Build stage, Run steps, Connector, Codebase, Build Infrastructure, and Trigger. In Pipeline Studio, locate the corresponding Visual and YAML settings and where you would introduce a Step Group.
3. Sketch the journey from commit to tested ARM64 image. Mark where continuous integration finishes and where delivery or deployment would begin.

**Checkpoint** — You can point to the source revision, the process that runs tests, and the image that CI produces.

### 2. Repair checkout and make the PR check reliable · 05–13

1. Start with [E1](lab/run-evidence.md#e1--checkout-and-pr-status). Compare a successful manual run and a triggered run. Trace the GitHub delivery, filter result, resolved codebase input, and checkout. Record the first boundary where the two runs diverge.
2. In the sandbox, repair the triggered build for `main` and configure PR verification for changes targeting `main`. Specify what should happen for push, PR, manual, scheduled, and custom webhook runs. Compare input sets and overlays for manual and triggered executions. Check the cloned SHA, PR base and head, and clone depth.
3. Configure or propose a required GitHub check for the PR. Identify the connector permissions needed for clone, codebase metadata, webhook access, and status reporting. Explain how you would handle the rate-limit response in E1.

**Checkpoint** — The matched event produces the intended checkout and status on the requested revision. A filtered event provides evidence that it was ignored.

### 3. Repair test reports and trace test selection · 13–19

1. Use [E2](lab/run-evidence.md#e2--test-report-and-test-selection) and the [game tests](test/game.test.js) to find whether the failing boundary is the test command, report production, or report collection. Make a minimal repair in the sandbox and use the Tests view to verify it. If you change the game, extend the relevant test and run it locally first.
2. On the lab PR, introduce one failing assertion and observe the step, report, PR check, and publication behavior before restoring it. Trace how a rerun differs from a new execution and where source, inputs, and logs are recorded.
3. The repository uses `node:test`. Use the supported Jest example in E2 for the Test Intelligence exercise. Check the feature and framework support for the tenant. Trace branch and PR baselines, merge events, selected and executed tests, and missing visualization. Propose the next run that would separate a selection issue from a report issue, plus a way to verify the full suite regularly.
4. Trace the new migration integration report separately from the game report. Use [E9](lab/run-evidence.md#e9--leaderboard-release-incidents) to determine what would pass against an empty database and fail with an older one. Run `node --test test/arcade.test.js` and use a throwaway edit to confirm the test catches an upgrade regression. Restore the edit after collecting evidence.

**Checkpoint** — A passing unit suite is visible in Harness, a failed assertion fails the PR check, and the next Test Intelligence investigation has a specific evidence request.

### 4. Build, smoke-test, and hand off the image · 19–27

1. Inspect the [Dockerfile](Dockerfile), [.dockerignore](.dockerignore), and [smoke script](scripts/smoke-image.sh). Explain the build context, runtime image, and writable volume boundary. Use [E3](lab/run-evidence.md#e3--image-build-and-publish) to investigate platform or daemon errors. Use E9 for a container that serves HTML but cannot retain a ranked score. Confirm the difference between process liveness and database readiness.
2. Compare the current Run-step-based release with the supported native Build and Push step in a sandbox that exposes it. Inspect connector and registry settings. Keep PR runs verify-only. Test whether a contributor can launch a manual run and select `main` without gaining registry write access. Record behavior for branch updates, manual verification, and a protected release.
3. Specify the release evidence your audit pipeline receives: source SHA, execution ID, tag, immutable digest, and smoke result. Decide what belongs in a registry, object storage, a package repository such as Artifactory or Nexus, a dependency cache, and Harness File Store. Include the image archive, JUnit file, a Helm package, and a reusable nonsecret configuration file in the decision.

**Checkpoint** — The tested image is linked to a source revision, and a downstream run can use the exact digest. The PR and manual verification paths have no publish side effect.

### 5. Restore scoped execution and contain a secret incident · 27–34

1. Compare [E3](lab/run-evidence.md#e3--image-build-and-publish) and [E4](lab/run-evidence.md#e4--identities-and-exposure-drill). Diagnose the registry and child-pipeline denials independently. Sketch Account, Organization, and Project scope. Map user and service-account access through groups, roles, resource groups, role bindings, and applicable tags. Propose a minimal change and test permissions with the actual caller.
2. Trace OAuth, SAML, and supported SSO options, MFA and session controls, and how SCIM affects group provisioning and deprovisioning. Explain which identity reads the registry credential from Harness or an external manager and which identity ultimately writes the image.
3. Work the exposure drill from E4. Propose containment and rotation, check logs and retained artifacts, and specify evidence of recovery. Verify the release identity cannot publish to the neighboring repository and the PR identity cannot use the release credential.

**Checkpoint** — Verify allowed release operations and expected denials at both boundaries. Record the secret-rotation and recovery evidence without including secret values.

### 6. Reuse the verification build safely · 34–42

1. Use the Verify stage template to start the live API with a disposable SQLite database. In an entitled sandbox, replace the Run-step process with a native **Background Step**. Find how the next step waits for readiness and reads the test script from the workspace. Break readiness in a sandbox copy, then restore the connection and verify a successful score submission. Contrast this with the packaged-image smoke test, which also replaces the container and checks persistence. Choose when selective stage execution is safe.
2. Find the publish step's digest **output variable** and the later step that consumes it. Design `Release_Audit` to accept this value and the source revision, and verify both success and failure transitions. Capture the child's output and confirm the caller has permission to execute it.
3. In the sandbox Project Template Library, create the [Step template](.harness/templates/ghost-relay-unit-test.yaml), [Stage template](.harness/templates/ghost-relay-verify.yaml), and [Pipeline template](.harness/templates/ghost-relay-workshop.yaml), in that order. Use the YAML editor for each template and keep the `v1` references. Create the [workshop pipeline](.harness/ghost-relay-workshop.yaml) from its YAML, then set the organization, project, GitHub connector, and your repository name. Choose the branch containing the workshop code on the first manual run. Use the **Classic** editor and the registered EC2 Docker runner. The full profile uses ARM64 emulation on that AMD64 VM. The workshop pipeline ends at verification and uses no registry write credential.
4. Follow the template chain in Pipeline Studio and find the version of each resolved template. Use [E5](lab/run-evidence.md#e5--template-and-governance-change) to plan a breaking `v2` release with a canary consumer and a way to reverse the change. Draft an OPA/Rego policy and test a passing and rejected definition. Identify where to inspect the policy evaluation and the corresponding audit event.
5. Pick a task to extend with a versioned Drone or third-party plugin and compare it with a custom plugin, a compatible GitHub Action, and a Bitrise step. Identify where it runs, the permissions it requires, and how to validate an upgrade. Decide where Git Experience fits for the pipeline and input configuration.

**Checkpoint** — A second consumer can verify Ghost Relay through the template, the audit pipeline receives a valid artifact identity, and the policy decision is visible.

### 7. Restore build infrastructure · 42–50

1. Start with [E6](lab/run-evidence.md#e6--build-infrastructure-incidents). Draw the GitHub webhook, Delegate-to-Manager, Delegate-to-Kubernetes, and build-pod-to-registry paths. Identify the failing component for each run before proposing changes to selectors, capacity, DNS, TLS trust, or proxy settings. Outline installing and upgrading a Kubernetes Delegate and contrast the Docker installation option.
2. Decide where each missing binary belongs and how to pin and verify that version from the process that uses it. Check the difference between a Delegate task and a build step. For a sandbox run, reproduce one failure using the lab resources, perform the minimum change, and capture the following run.
3. Compare Harness Cloud, ephemeral Kubernetes, a local runner, and self-managed VMs for the same game. Plan the Linux build, Windows verification, and macOS verification. Specify OS and architecture, the choice of host or container execution, tool versions, placement, maintenance owner, and evidence of success for each.

**Checkpoint** — Each failure has a diagnosis tied to execution evidence, and the chosen runtime can build or verify the expected artifact with the intended isolation.

### 8. Improve speed and reliability with measurements · 50–57

1. Compare the timing records in [E7](lab/run-evidence.md#e7--cold-builds-warm-builds-and-queue-time). Measure queue, provision, dependencies, and build/test separately. Diagnose a cache miss against the inputs and identify what changes when `package-lock.json`, architecture, or toolchain changes.
2. Design a **Cache Intelligence** key for the same matrix on supported build infrastructure. Compare it with the self-managed runner and measure repeated builds. Use a lockfile change to test invalidation. Explain why the working database, `dist/`, and `node_modules/` have different lifecycles. Compare the download cache with Docker layer caching, explicit object-store save/restore, multilayer caching, and Build Intelligence where applicable.
3. Run the workshop against `workshop-drills` with `run_profile=quick` and `dependency_fault=none`. Find the three repeated grid checks in the execution graph, then find their test cases under **Publish grid reports** in the Tests tab. Then try `run_profile=full`. Predict the theme and architecture combinations that will build and which instance will run the canary step. Check your prediction against the execution graph and inspect which values `<+repeat.item>`, `<+matrix.theme>`, and `<+matrix.target>` resolved to. Find the JEXL comparison that selects the profile and the `&&` condition that selects the canary. Compare this fan-out with an unparameterized `parallelism` strategy.
4. In the full profile, use the `once` and `always` values of `dependency_fault` to exercise the Install Dependencies failure strategy. The drill targets one matrix cell. For each run, record the attempt count, time between attempts, final status, and which build steps ran afterward. Compare this with a broken game assertion. Explain why the dependency step can be retried and whether the same policy belongs on a test, build, or registry push. Use the YAML to confirm your prediction after you have traced the execution.
5. Set a concurrency budget and record what will count as enough improvement to keep the change. Compare cold and warm runs at the same revision where the sandbox allows. Use [E8](lab/run-evidence.md#e8--workshop-execution-records) for the full matrix and failure-strategy exercises if the sandbox is busy.

**Checkpoint** — The proposed gain is measurable, each matrix cell has useful output, and a dependency change invalidates the cache you intended.

### 9. Show the release evidence · 57–60

Use Pipeline Studio execution history, Inputs, Tests, Artifacts, logs, and Audit Trail to tell the story from PR to digest. Identify the team that receives failure notifications and which questions an enterprise dashboard, including a legacy Looker-backed dashboard if available, should answer. Leave a short handoff with the PR SHA, the tested release digest or its pending status, a denial that proved isolation, and one infrastructure or performance finding.

### CI coverage added for the leaderboard release

| CI concept | What it protects in Ghost Relay |
| --- | --- |
| Parallel Run steps with separate JUnit reports | Game rules and API/database regressions are visible independently. Both must pass before packaging. |
| Background Step and readiness check | The API contract runs over HTTP against a disposable database. Bounded readiness checks make startup failures distinguishable from rule or score failures. |
| Database compatibility and restart testing | The integration suite upgrades a seeded v1 database. The image smoke test verifies a saved score across container replacement with the same volume. |
| Cache Intelligence | Compare a proposed npm download cache key with the actual runner. Harness supports this feature on Cloud and Kubernetes infrastructure. |
| Publish gate and output variable | A registry push on `main` hands off the immutable image address to the next step. The workshop asks learners to pass it to a downstream pipeline with the necessary permissions. |

The existing lab also traces native Build and Push, Test Intelligence, Kubernetes and Delegate administration, and external artifact storage where the training account exposes them. For a tenant with Security Testing Orchestration or Supply Chain Security, the same tested image digest gives a concrete target for a pre-promotion image scan and provenance or SBOM checks. [Harness build, push, upload, and download](https://developer.harness.io/continuous-integration/use-harness-ci/use-harness-ci/build-and-upload-artifacts) · [Harness Cache Intelligence](https://developer.harness.io/continuous-integration/use-harness-ci/use-harness-ci/caching-ci-data/cache-intelligence) · [Harness Background Step](https://developer.harness.io/continuous-integration/use-harness-ci/use-harness-ci/manage-dependencies/background-step-settings)

### Exam objective coverage

The checkpoints map to all **67 published objectives**. `D`, `A`, and `X` identify objective numbers in the University blueprint. The links are reference material for the same sequence above. [Harness University CI exam blueprints](https://developer.harness.io/university/software-delivery-agent/continuous-integration#certifications)

[Harness templates](https://developer.harness.io/harness-platform/use-harness-platform/templates/use-a-template) · [Matrix and repeat strategies](https://developer.harness.io/harness-platform/use-harness-platform/pipelines/looping-strategies/looping-strategies-matrix-repeat-and-parallelism) · [JEXL conditions](https://developer.harness.io/harness-platform/use-harness-platform/pipelines/step-skip-condition-settings) · [Failure strategies](https://developer.harness.io/harness-platform/use-harness-platform/pipelines/failure-handling/define-a-failure-strategy-on-stages-and-steps)

| Checkpoint | Objectives |
| --- | --- |
| 1. Establish the baseline | `D1.1–D1.3`, `D2.1` |
| 2. Repair checkout and the PR check | `D3.1`, `D5.1–D5.2`, `D6.1`, `A5.1–A5.3`, `X3.1`, `X8.2` |
| 3. Repair reports and trace test selection | `D2.2`, `D7.1–D7.2`, `D8.2`, `X5.1–X5.2` |
| 4. Build and hand off the image | `D4.1–D4.3`, `A8.1–A8.3`, `X2.1` |
| 5. Restore scoped execution | `D6.2–D6.3`, `A2.1–A2.3`, `A3.1–A3.2`, `A7.1–A7.3`, `X4.1–X4.2` |
| 6. Reuse verification safely | `D9.1–D9.2`, `A1.1–A1.3`, `A3.3`, `A4.1`, `A6.1–A6.3` |
| 7. Restore infrastructure | `D3.2`, `A4.2–A4.3`, `A9.1–A9.3`, `X1.1–X1.2`, `X6.1–X6.2`, `X8.1`, `X9.1–X9.2` |
| 8. Improve speed and reliability | `D2.3`, `D8.1`, `X2.2`, `X3.2`, `X7.1–X7.2` |
