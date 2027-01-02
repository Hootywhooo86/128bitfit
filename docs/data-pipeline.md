# Data pipeline and app file map

Reference for the offline databases and where things live. The product brief is
`CLAUDE.md`; this is the mechanical detail behind it.

## Generated assets (commit these)

| File | Source | Size | Contents |
|------|--------|------|----------|
| `assets/data/exercises.json` | [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain) | ~982 KB | 876 exercises |
| `assets/data/foods.json` | [USDA FoodData Central](https://fdc.nal.usda.gov/) (public domain) | ~19.9 MB | 16,009 foods: Foundation + SR Legacy (API), 5,431 FNDDS survey foods (bulk download) and 2,464 Canadian Nutrient File foods |
| (same file, source `cnf`) | [Canadian Nutrient File 2026](https://open.canada.ca/data/en/dataset/a289fd54-060c-4a96-9fcf-b1c6e706426f), Health Canada | | Open Government Licence – Canada. Credit on the About screen: "Contains information licensed under the Open Government Licence – Canada". Never suggest endorsement. |

Optional and gitignored: `assets/exercises/` image files (~120 MB). Paths in the
JSON still reference relative image names, so the app works without them.

### RepDB (built, never committed)

`scripts/build-repdb.mjs` adds [RepDB](https://github.com/RepDB/exercise-dataset)'s
exercises that free-exercise-db does not already have (about 500 of 601, matched by
normalised name) with their start/peak pictures resized to 256px (~3.3 MB). It fetches a
pinned commit and writes `generated/repdb/` (gitignored): `exercises.json`, `images/`,
and `index.ts`, which requires each image so Metro bundles them for offline use.

- **Licence:** in-app use with the visible credit "Exercise data by RepDB (repdb.co)"
  (Settings → About, the exercise detail screen, README); no republishing the dataset.
  This repository is public, so the output must never be committed.
- **Resolution:** code imports `repdb-generated`. Metro resolves it to
  `generated/repdb/index.ts` when present and to `lib/repdb-stub.ts` (empty) otherwise;
  TypeScript and vitest always see the stub. A plain checkout builds and tests with no
  RepDB exercises.
- **Mapping:** `scripts/repdb-map.mjs` maps RepDB's anatomical muscles and equipment
  onto the app's vocabulary (what the muscle map draws and the library filters on). An
  unmapped value fails the build rather than shipping an untagged exercise.
- **Ids** are `repdb:<id>`, so they cannot collide with the catalogue. The import tracks
  RepDB's checksum separately (`repdb_checksum` in `meta`), so a build with or without
  it re-imports once and user-made exercises are preserved as before.
- **CI:** `apk.yml` runs the script before building. `npm run verify:import` includes
  the RepDB rows when they have been built.

```bash
node scripts/build-repdb.mjs                   # fetch the pinned commit
node scripts/build-repdb.mjs --from ../repdb   # or use a local clone
```

Current counts and checksums live in `db/data-manifest.ts`.

## Regenerating

```bash
cp .env.example .env   # then set FDC_API_KEY
npm install

npm run build:exercises              # JSON only (default)
npm run build:exercises:images       # also download images into assets/exercises/

npm run check:usda                   # verify API key + ping FDC
npm run build:foods                  # Foundation + SR Legacy → foods.json
npm run build:foods -- --survey      # also FNDDS survey foods (API)
npm run build:foods -- --survey-file=surveyDownload.json   # FNDDS from the bulk download, no key
npm run build:foods -- --cnf-dir=path/to/cnf   # Canadian Nutrient File CSVs, unzipped, no key
npm run build:foods -- --branded --max=5000
npm run build:foods -- --debug

npm run verify:import                # headless: JSON → SQLite with expected counts
```

After regenerating either JSON, recompute `db/data-manifest.ts` (or bump
`version`) so devices re-import. That manifest is the single source for the
expected counts: `npm run verify:import` reads them from it and fails on a
mismatch, so there is no second place to update. It uses Node's built-in
`node:sqlite` (Node 22+) and needs no Expo runtime.

Both `npm run typecheck` and `npm run verify:import` run in CI on every push and
pull request — see `.github/workflows/ci.yml`.

## USDA pipeline rules (do not regress)

These are enforced in `scripts/build-food-db.mjs`. They exist because the API
rejected the obvious approach.

- **Never request more than 25 nutrient IDs in an API filter** — USDA rejects it.
  Fetch with no nutrient filter and map the ~31 nutrients client-side.
- **Branded foods: prefer `labelNutrients`** (per serving) over `foodNutrients`,
  and set `nutrition_basis` to match.
- **Energy nutrient IDs**: 1008, 2047, 2048 are kcal; 1062 is kJ and converts at
  `kcal = kJ / 4.184`. When several are present the priority is 1008 > 2048 >
  2047; kJ is only used when no kcal value was found.
- **Batches of 12**, with retry backoff 3/6/9/12/15s on 504s, timeouts and 429s.
- **Skip foods with no usable energy** and report the skip counts at the end.

## Record shapes

### Exercise

`id`, `name`, `force`, `level`, `mechanic`, `equipment`, `primaryMuscles`,
`secondaryMuscles`, `instructions`, `category`, `images`

### Food

- `id` / `source_id` (fdcId), `name` / `description`, `source`
  (`foundation` | `sr_legacy` | `survey` | `branded`)
- `barcode` / `gtin` when present
- `serving_size`, `serving_unit`, `nutrition_basis` (`per_100g` | `per_serving`)
- `nutrients` map — 31 keys, nulls allowed: calories, protein, fat, carb, fiber,
  sugars, saturated_fat, trans_fat, cholesterol, sodium, potassium, calcium,
  iron, magnesium, phosphorus, zinc, copper, manganese, selenium, vitamin_c,
  thiamin, riboflavin, niacin, pantothenic_acid, vitamin_b6, folate,
  vitamin_b12, vitamin_a, vitamin_d, vitamin_e, vitamin_k

Consumers must respect `nutrition_basis` — a branded per-serving record and a
Foundation per-100g record are not interchangeable. `lib/nutrition.ts` handles
this; go through it rather than doing the arithmetic inline.

---

## App file map

The Expo app lives at the **repo root** (Expo Router `app/` directory). Data
pipelines stay in `scripts/` + `assets/data/`. Run with `npx expo start` (or
`npm start`).

- SQLite schema: `db/schema.ts`. Migrations in `drizzle/`, generated with
  `npm run db:generate`.
- Import: `db/import.ts`, checksum-gated via `db/data-manifest.ts`. Do not parse
  the JSON into the UI on every launch. The replace runs in one transaction
  (250-row batches, yielding a frame between them so the progress bar draws):
  a failure part way leaves the previous catalogue intact.
- Indexes: `ensureIndexes()` in `db/import.ts`, `CREATE INDEX IF NOT EXISTS`
  on every launch — library search, plus the foreign keys every workout read
  joins on (`sets.session_exercise_id`, `session_exercises.session_id` /
  `exercise_id`, `workout_sessions.status`, `food_logs.logged_at`).

### Train / workouts

- Schema: `routines`, `routine_exercises`, `workout_sessions`,
  `session_exercises`, `sets`
- Queries: `db/workout-queries.ts`; starter seed: `db/seed-routines.ts` — once
  ever, flagged by the `starter_routines_seeded` setting, never re-seeded when
  the table is empty (deleting every routine used to bring the starters back).
- Deleting: sessions in `app/train/history.tsx`, routines in
  `app/train/routines.tsx`. Both use a visible Delete on the row, never a
  long-press — the normal tap on a routine starts a workout.
- Rest timer: `lib/rest-timer.tsx` + `lib/rest-timer-notifications.ts`
- Screen wake lock: `lib/session-awake.ts` (the rule) + `lib/use-session-awake.ts`
  (the effect). Held only while a session is `in_progress`, released on unmount.
  `expo-keep-awake` needs no permission and no config plugin — it sets
  `FLAG_KEEP_SCREEN_ON`. Setting `keep_awake`, on by default.
- Screens: `app/(tabs)/train.tsx`, `app/train/active.tsx`,
  `app/train/add-exercise.tsx`, `app/train/summary.tsx`
- Logging a set is one `updateSet` (tick, numbers and unit together), then a
  re-read of this session's sets only (`db/workout/live-sets.ts`, merged by
  `lib/live-workout.ts`). Bests, last time and suggestions come from other
  sessions and cannot change on a tick, so the full `loadActiveWorkout` runs
  when the screen opens and after structural changes (swap, reorder, track,
  note), not per set. `db/live-workout-db.test.ts` proves the merge equals a
  full reload and times both.
- Feel: `lib/haptics.ts` (set, record, rest end in the app, level-up) and the
  app's own Reduce motion, both in `lib/fx-prefs.ts` as the `fx_haptics`
  (on by default) and `fx_reduce_motion` (off) settings. `useReduceMotion()`
  in `lib/motion.ts` is the phone's setting OR the app's; every animation in
  `components/fx/` checks it, as does the screen transition in `app/_layout.tsx`.
  Animations never block a tap: they draw with pointer events off, or change
  only how a mounted, touchable view looks.

### Rest timer notifications

- Package: `expo-notifications` (config plugin in `app.json`; Android channel `rest_timer`)
- On first timed rest: explain, then request notification permission
- Rest start schedules a local notification for rest end; +15 / Skip / complete
  cancel or reschedule it
- Notification category actions `+15s` and `Skip` appear on the delivered alert
- Tapping the alert opens the active workout when `sessionId` is known
- **Do not rely on `setTimeout` alone when backgrounded** — the OS schedule is
  the completion signal
- iOS Silent / Focus may mute the notification sound

### Exercise search

- `listExercises` matches name, both muscle columns, equipment and category —
  "chest" finds the bench press, "hamstrings" finds 277 exercises where a name
  match alone found none. Name matches rank first so "row" still leads with rows.
- Custom exercises: `app/exercise/new.tsx`, reachable from the library **and**
  from `app/train/add-exercise.tsx` with a `sessionId`, which adds the finished
  exercise straight into the running session.

### Calorie targets

- `lib/body.ts` holds Mifflin-St Jeor (9.99 coefficient, as Gym Geek's
  calculator states it), the five Harris-Benedict activity factors
  (1.2 / 1.375 / 1.55 / 1.725 / 1.9) and the goal fractions (±10%, ±20%).
- Activity and goal are settings (`activity_level`, `goal`); they were a single
  hardcoded 1.375 before. `getCalorieProfile()` carries the activity level so
  the floor and the suggestion agree on maintenance.
- The floor in `lib/calorie-floor.ts` still has the last word on every target —
  non-negotiable #6 — so no goal can produce a target below BMR.

### Building a routine

- `createRoutine` / `updateRoutine` in `db/workout-queries.ts`;
  `app/train/build-routine.tsx` is both builder and editor (pass `id` to edit).
  Position comes from array order, so two exercises cannot claim one slot.

### Personal records

- Rule: `lib/personal-records.ts`. Two kinds kept apart — **heaviest** (a
  measurement) and **best estimated 1RM** (Epley, capped at 12 reps, always
  labelled as a formula rather than a lift). Ties do not count; the first ever
  set of an exercise is not a record; units are never compared across.
- Queries: `recordBefore()`, `personalRecordsIn(sessionId)` (judged against
  everything before that session started, one per exercise), and
  `listPersonalRecords()` for the screen.
- Shown as 🏆 on the workout summary and at `app/train/records.tsx`.
- Warm-ups and discarded sessions are excluded — a warm-up is not an attempt.

### Imported exercises with no muscles

- openGym references its built-in exercises by number and its backup carries
  neither names nor muscles, so they import as `openGym 0577` with `[]` muscles
  and colour nothing on the map. On a real backup: 101 exercises, 3,956 sets,
  93% of the history.
- `listUntaggedExercises()` finds them (sets logged, no muscles), ordered by set
  count. `mergeExerciseInto(from, to)` re-points `session_exercises` and
  `routine_exercises` then deletes the placeholder, so the history keeps its
  weights and dates and the map fills in retroactively.
- Screen: `app/train/match-imported.tsx`, linked from the muscle card on Home
  whenever untagged exercises exist — a grey map with a full history has to say
  why.

### Fuel / nutrition logging

- Schema: `food_logs`, `water_logs`, `settings` (calorie/protein/water targets)
- Queries: `db/food-queries.ts`; macros helper: `lib/nutrition.ts`
- Screens: `app/(tabs)/fuel.tsx`, `app/fuel/add.tsx`, `app/fuel/edit/[id].tsx`
- Barcode: `app/fuel/scan.tsx` + `app/fuel/custom.tsx`; lookup `db/barcode-queries.ts`
- Sleep is attributed to the day you **wake up**, not the day the session
  started (`lib/health/sleep.ts`), and `readDays` reads sleep from one day
  earlier than the rest of the range so a night that began the previous evening
  is caught. Sleep is also never zero-filled on an empty result, unlike the
  counters — no session means nobody recorded one.
- AI vision: `visionSupport(provider, modelVision)` in `lib/ai-coach.ts`.
  Anthropic/OpenAI/Gemini always; Hugging Face depends on the model, which the
  router reports as `architecture.input_modalities` and `parseHfModels` reads
  into `HfModel.vision`. The flag is saved as `ai_model_vision` when a model is
  picked, so the check is offline; a hand-typed model is 'unknown' and the call
  is attempted rather than refused.
- Hugging Face photo rotation: `lib/ai-fallback.ts` holds the family order
  (DeepSeek → Kimi → Qwen → Gemma → Apertus) and the rule for which failures are
  worth retrying; `lib/ai-vision-call.ts` runs a photo request down the chain.
  Families resolve against the live router listing (vision models only, most
  live providers first) with a snapshot fallback. A 401/403 never rotates — the
  key is the same everywhere. Only Hugging Face rotates; the other providers
  serve one vision family each.
- API keys: `lib/api-key.ts` sanitises a pasted key (first non-empty line, all
  whitespace and zero-width characters stripped) on both save and read, so a
  key already stored broken is repaired without re-pasting.
  `describeKeyProblem()` validates before the key reaches a header, and
  `sanitizeBaseUrl()` gives a pasted custom endpoint the same treatment — it is
  the other user-pasted value that reaches the network layer.
- Transport failures are translated by `lib/net-errors.ts` before they are
  shown. A native request rejection becomes "paste the key again" rather than
  `java.lang.IllegalArgumentException: Unexpected char 0x0a at 44`. An error it
  does not recognise is passed through unchanged — a mysterious message the
  user can search for beats a friendly one that says nothing.
  `lib/ai-secure.ts` reads the key back after writing it and throws
  `AiKeyStoreError` if it did not stick. It used to swallow the failure, so the
  key lived in memory until the app closed and then vanished silently.
- Label scan: `app/fuel/label.tsx`, two shots — front of pack then nutrition panel.
  The pack shot becomes the food's photo and gives a name guess
  (`lib/package-label.ts`); the panel shot is OCR'd for numbers
  (`lib/nutrition-label.ts`) and discarded. Step 1 is skippable, and skipping it
  falls back to the panel shot as the photo. The name is a guess: it pre-fills
  an editable field and the form says where it came from.
- Open Food Facts: `lib/open-food-facts.ts` (per-barcode v2 API); cache table
  `off_food_cache`. ODbL share-alike — per-barcode lookups only, no bulk ingest.
- Lookup order: local USDA barcode/gtin → OFF cache → OFF API → custom food form

### Home + Coach (BYO key)

- Schema: `weight_entries`, `coach_threads`, `coach_messages`; settings keys for
  goals and AI prefs (`ai_provider`, `ai_model`, `ai_base_url`)
- Queries: `db/weight-queries.ts`, `db/settings-queries.ts`, `db/coach-context.ts`,
  `db/ai-settings.ts`, `db/coach-chat.ts`
- AI client: `lib/ai-coach.ts` (Anthropic / OpenAI / Gemini / OpenRouter / custom
  OpenAI-compatible); keys in `lib/ai-secure.ts` via expo-secure-store
- Coach builds a SQLite context pack and calls the selected provider. Real
  responses only — if there is no key, show the stub UX, never invented output.

### The shell and the design system

`prototype/app-shell.html` is the visual spec — CLAUDE.md says so — and the
first port of these screens did not follow it. It used stock navigation headers
showing the route name, react-navigation's default tab bar, and per-screen
one-off styles. The result was a generic dark app rather than this one.

The fix was to stop styling screens individually:

- **`lib/theme.ts`** holds the prototype's `:root` variables verbatim. If a
  value here and a value there disagree, the prototype is right.
- **`components/ui.tsx`** is one component per prototype CSS class, and each
  names its counterpart: `Screen` (`main`), `Label` (`.lbl`), `Card` (`.card`),
  `CardHead` (`.ch`), `MenuRow` (`.mrow`), `Stat3` (`.st3`),
  `SessionCard` (`.sess`), `MacroBar` (`.mac`), `Bar` (`.jbar`),
  `QuickActions` (`.qa`), `Note` (`.note`). Screens are assembled from these.
- **`components/TopBar.tsx`** (`.bar`) always reads `FITPIX` with the
  section beneath it in pixel type — never the route's name. The stock header
  is off by default in `app/_layout.tsx`; a screen not yet ported re-enables a
  styled one rather than being left with no way back.
- **Fonts.** Silkscreen for section labels, headers and tab labels; Inter for
  body text. The first frame is held until both load, so labels do not reflow
  from the system font.

Two typefaces, two jobs: pixel type never runs as body text, and body type
never appears in a section label.

### Zero vs no data

- The rule from CLAUDE.md's empty-state table: `0` claims a measurement was
  taken and came back zero; absence gets a dash or a prompt. Never conflate them.
- Where it is enforced: `lib/health/types.ts` (`steps: number | null`),
  `lib/calorie-ring.ts` (`consumed: number | null`). Both keep the decision in a
  typed state so it is testable, rather than inside JSX.
- Callers must opt in — `number` satisfies `number | null`, so typecheck will not
  catch a screen still passing a filled zero. `app/(tabs)/fuel.tsx` and
  `app/(tabs)/index.tsx` pass `logs.length > 0 ? totals.calories : null`.
- A *logged* zero (a 0 kcal drink) is a real reading and keeps the normal
  display. Only absence gets the empty treatment.
- `app/(tabs)/coach.tsx` counts completed sessions and says it has nothing to go
  on rather than inventing encouragement.

### Network deadlines

- `lib/net.ts` — use `fetchWithTimeout`, never bare `fetch`. Every call site has
  a deadline: `LOOKUP_TIMEOUT_MS` (8s) for a lookup someone is waiting on
  mid-workout, `AI_TIMEOUT_MS` (60s) for a model reply.
- **Error handling is not enough on its own.** A hung request never rejects, so
  the offline paths downstream never run — non-negotiable #4 says the UI never
  waits on the network, and only a deadline delivers that.
- A `signal` passed inside `init` is composed with the deadline, not replaced.
  Overwriting it silently breaks cancel buttons; `lib/ai-coach.ts` passes its
  signal that way.
- A deadline breach throws `NetworkTimeoutError`; an outer cancel keeps its own
  rejection, so a deliberate cancel is never reported as a timeout.
- Open Food Facts lookups surface `reason: 'timeout'` separately from
  `'network'`, and `db/barcode-queries.ts` turns it into a message that points
  at the custom food form.

### Set pre-fill

- `lib/set-prefill.ts` (pure) decides what a new set starts with;
  `getLastPerformance()` in `db/workout-queries.ts` does the lookup
- Seeds all three creation paths: `startRoutineWorkout`, `addExerciseToSession`
  and `addSet`. Adding a fourth means seeding it too, or logging silently gets
  slower again.
- Precedence is: the previous set in this session > the routine's target reps >
  last session. Weight always comes from last session, because a routine never
  carries one.
- **Only completed sets of completed sessions count.** An abandoned workout is
  full of pre-filled values nobody lifted; seeding from those would compound a
  guess into a record.
- The lookup is scoped to one `session_exercises` row, not to
  `session_id + exercise_id`. An exercise can appear twice in a workout, and
  matching on the pair merges both blocks into one interleaved list.
- `app/train/active.tsx` shows `Last: 135×8, ...` above the sets so a pre-filled
  number reads as last week's rather than as something already logged.

### Building an Android APK

```bash
npx eas build -p android --profile preview   # cloud, needs an Expo login
```

Or locally, with the Android SDK installed and `ANDROID_HOME` set:

```bash
npx expo prebuild --platform android --clean
cd android && ./gradlew assembleRelease
# -> android/app/build/outputs/apk/release/app-release.apk
```

`android/` is generated and gitignored — configure the build through `app.json`,
never by editing that directory, or `prebuild` will discard the change.

Two things the build depends on:

- **`minSdkVersion` is 26**, set via the `expo-build-properties` plugin.
  Health Connect's `androidx.health.connect:connect-client` declares
  `minSdk 26`; Expo defaults to 24, and the manifest merge fails outright
  without this. Nothing in typecheck or the test suite catches it — only a real
  build does.
- **`android.package`** is `com.hootywhooo86.bit128fit`. Package segments cannot
  begin with a digit, so `128bitfit` cannot be one. This is permanent once
  published to Play.

The release build is signed with the debug keystore (the React Native template
default), which is fine for sideloading but must be replaced with a real upload
key before any Play submission.

**Size: cut the emulator architectures.** A default `assembleRelease` is a
universal APK carrying native libraries for all four ABIs, and those libraries
are most of the download:

| | compressed |
| --- | --- |
| `lib/x86` | 29.5 MB |
| `lib/x86_64` | 28.8 MB |
| `lib/arm64-v8a` | 27.4 MB |
| `lib/armeabi-v7a` | 18.6 MB |
| JS bundle | 6.1 MB |
| dex | ~20 MB |
| **universal APK** | **135 MB** |

`x86` and `x86_64` exist for emulators; no phone uses them. Dropping them takes
the APK to about 77 MB while still installing on both 32- and 64-bit devices:

```bash
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

Pass the ABI list on the command line rather than editing
`android/gradle.properties`, which `prebuild` regenerates.

R8 (`enableProguardInReleaseBuilds`) would take another ~12 MB off the dex, and
is deliberately **not** enabled: shrinking can strip classes that Expo modules
reach by reflection, and the failure mode is a crash on launch that no test in
this repo would catch. Turn it on when there is a device to test the result on.

### Getting the APK onto a phone

`.github/workflows/apk.yml` builds it and attaches it to a GitHub Release.
Run it from the Actions tab with a tag (`v0.1.0-alpha.1`); the release page
gives a plain download link that works in a phone browser with no login and no
zip to unpack. The workflow runs `verify:import` first, so a build that lost its
bundled exercise or food database fails instead of shipping hollow.

### Running the app

The real target is **Android with a dev build** — Expo Go cannot load the native
modules this app uses (SQLite, notifications, camera, secure store, Health
Connect). `eas.json` has the profiles:

```bash
npx eas build -p android --profile development   # dev client, hot reload
npx eas build -p android --profile preview       # standalone APK to sideload
```

A web build also runs, which is the quickest way to click through the UI:

```bash
npm run build:web    # expo export -p web
npm run serve:web    # → http://localhost:8090
```

Two things about web, both load-bearing:

- `metro.config.js` adds `wasm` to `assetExts`. expo-sqlite's web worker imports
  `wa-sqlite.wasm`, and without it the bundle cannot resolve the file and the
  app 500s before rendering.
- `scripts/serve-web.mjs` sets COOP + COEP. SQLite on web runs in a worker using
  SharedArrayBuffer, which browsers only expose on a cross-origin-isolated page,
  so a plain static server is not enough.
- `npx expo start --web` (dev server) still fails with "Worker chunk not found"
  — an Expo dev-serializer issue, unrelated to the config above. Use the export.
- Web needs OPFS `createSyncAccessHandle`. Desktop Chrome has it; some headless
  browsers do not, and there the worker hangs with "Sync operation timeout".

### Tests

- `npm test` (vitest, `npm run test:watch` while working). Runs in CI across
  UTC, America/Los_Angeles, Pacific/Kiritimati (UTC+14) and Asia/Kathmandu
  (+05:45) — **the matrix is load-bearing**: replacing `dayKey` with
  `toISOString()` passes a UTC-only run and fails in Los Angeles.
- Unit tests cover the pure modules only: `lib/calorie-floor.ts`,
  `lib/export/csv.ts`, `lib/export/json.ts`, `lib/health/dates.ts`. Those are
  deliberately free of React Native, database and filesystem imports so they can
  be tested without a device — keep it that way when extending them.
- Anything touching SQLite, Health Connect or the filesystem is not covered here
  and still needs a real build.

### Calorie floor

- `lib/calorie-floor.ts` (pure) + `lib/avatar.ts` for the Mifflin–St Jeor BMR
- Floor is the highest of: an absolute minimum (1200 kcal, 1500 for male
  profiles), the user's BMR, and 75% of TDEE (the 25% deficit cap)
- When TDEE is known the deficit cap always dominates BMR — TDEE is BMR × 1.375,
  so 75% of it is ~1.03 × BMR. Both bounds stay explicit so the rule survives a
  change to the activity multiplier.
- **Enforced in `db/settings-queries.ts` `updateAppSettings()`**, the single path
  into the `calorie_target` setting. Do not clamp in a screen instead — the other
  screens would be a way around it.
- Screens call `previewCalorieTarget()` only to explain the change; enforcement
  does not depend on them doing so
- Onboarding logs the weigh-in *before* saving goals, so the floor computes
  against a profile that has a weight in it
- `ensureDefaultGoals()` in `db/food-queries.ts` seeds 2200 unclamped; that runs
  before any profile exists, where the floor is at most 1500, so it cannot land
  below it. Known gap: a stored target is not re-clamped if the body profile
  changes later — it is corrected on the next save.

### Data export

- `lib/export/` — `csv.ts` and `json.ts` are pure (no db, no filesystem) and carry
  the logic worth testing; `collect.ts` reads SQLite; `index.ts` writes the files
- Screen: `app/settings/export.tsx`, linked from Settings
- Output: a timestamped folder under the document directory holding
  `128bitfit-export.json` (complete, re-importable) and one CSV per table
- **Exported:** routines, routine_exercises, workout_sessions, session_exercises,
  sets, food_logs, water_logs, weight_entries, settings, coach_threads,
  coach_messages
- **Not exported, and the JSON says so in an `excluded` block:** `exercises` and
  `foods` (bundled public-domain reference data, ~9 MB, not the user's),
  `off_food_cache` (a reconstructible ODbL cache — exporting it would
  redistribute third-party data), `meta` (internal bookkeeping)
- API keys are never exported. They live in expo-secure-store; nothing in
  `lib/export/` reads them. Keep it that way.
- Rows pointing at bundled tables carry the resolved name (`exercise_name`,
  `food_name`) so each file stands alone without the reference data
- CSV text cells starting with `= + - @`, tab or CR are prefixed with `'`, because
  a spreadsheet would otherwise execute them. Numbers skip that guard, so a
  negative value stays `-5` rather than becoming text. JSON is the lossless copy.

### Muscle load (the muscle map)

- `lib/muscle-load.ts` (pure) — the 17 muscle groups the bundled exercise data
  actually uses, the tally and the load buckets. A set counts fully for a
  muscle an exercise targets and half for one it assists.
- `db/muscle-queries.ts`: `getMuscleTally(since)` counts completed sets of
  **completed** sessions — an abandoned workout is full of values nobody
  lifted, and colouring a muscle from those would invent training.
  `getSessionMuscleTally(id)` counts the ticked sets of one workout whatever
  its status, so the map under a live workout fills in set by set.
- Unknown muscle names are ignored rather than guessed at, so a typo in the data
  shows up as a missing muscle instead of load on the wrong one.

#### The figure

The figure is pixel art drawn in code, not an image: `lib/muscle-figure/`.

- `shapes.ts` is the anatomy: ellipses, tapered capsules and polygons on a
  64 × 128 canvas, left half only, mirrored. The silhouette pieces say which
  muscle their pixels default to (an arm is triceps unless the biceps shape
  claims it); detail shapes split groups into separately shaded pieces — three
  quad heads, two calf heads, a six-pack — with a `:name` suffix.
- `figure.ts` rasterises that to 128 × 256 per view (the left half is sampled
  and copied, so the sides match exactly), then lights it once: each piece is a
  dome as tall as it is wide on a body rounded at its edges, and the slope of
  that height field against a lamp at the top left picks one of six tones.
  Pieces meet at thin dark seams; the outline takes the darkest tone of the
  body beside it on the lit side and is black on the shadow side; a rim light
  lifts the right edge; the brightest point of each big muscle gets a glint.
  This is built once per view and cached. `paint()` runs per tally: each
  trained muscle is coloured **whole**, in the heat colour for its count
  (`loadLevel`). Only untrained muscles are grey.
- `figure3d.ts` + `figure3d.json` are the same man in 3D, sixteen angles
  standing and sixteen flexing. `scripts/build-figure-3d.py` ray-marches the
  model and stores material and tone per pixel, never colour, so the app paints
  it from the same tally. `components/MuscleMan3D.tsx` turns it, on Progress.
- Colour rules from CLAUDE.md hold: the body is neutral grey, the only hues
  are the fixed load scale (`colour.ts` mirrors `muscleHeat`), never the
  accent. Heat ramps shift a few degrees cooler in shadow and warmer in light;
  that keeps each ramp the same colour family, so it still means one thing.
- `components/PixelMuscleMap.tsx` draws it with react-native-svg, one path per
  colour, at a whole number of physical pixels per figure pixel so edges stay
  sharp. Tapping a muscle names it and its set count.
- It appears under the live workout and the workout summary
  (`components/workout/WorkoutMuscleCard.tsx`, this session's sets) and on
  Progress (the chosen window).
- `figure.test.ts` checks every muscle group has pixels on some view, the two
  sides match, an empty tally paints no load colour, one set colours a whole muscle and
  stops at the full count, the scale order, and that the SVG paths cover every
  pixel once.
- The drawing is original to this repo, so it carries the repo's licence. (It
  replaced artwork whose licence was never established.)

### Finding food (Fuel → Add food)

- **Offline search** (`lib/food-search.ts`, pure): every word must appear, in
  any order ("egg large" finds "Eggs, Grade A, Large, egg whole"); plurals
  count as the singular; a short list of synonyms covers UK and US names
  (yoghurt, prawn, courgette, mince…); a typo of one or two letters matches
  only when nothing matches exactly. Ranking puts the food itself above
  dishes that mention it (a name whose first or second part is exactly what
  was typed), favours whole/raw/plain forms, sinks baby food and dry mixes
  unless asked for, and lifts your own foods and ones you have logged in the
  last 180 days. `searchFoods` builds the index once and rebuilds it when the
  catalogue changes (count, last rowid, and total name length, so a rename
  counts) — and skips even reading that key when nothing has been written
  since (`total_changes()` and `data_version` unchanged). The typo pass
  matches against the catalogue's distinct words once per query, not every
  food's words. About 5–15 ms a search over 16k foods; the tests run on the
  real bundled catalogue, and `lib/food-search-equivalence.test.ts` holds the
  results to the original implementation's (`lib/__fixtures__/`).
- **FNDDS survey foods** are bundled for everyday foods as eaten ("Egg, whole,
  fried with butter", "Pizza, cheese"). Their serving is the first real
  household portion (one large egg, 50 g), not FNDDS's "quantity not
  specified" average.
- **Canadian Nutrient File** (`--cnf-dir`, source `cnf`, ids `cnf-<Food_Code>`):
  Health Canada's 2026 CSV edition. Foods with `Food_Source_Code` 0 are
  unchanged USDA copies and are skipped, so search doesn't show the same food
  twice; what's kept is Canadian-analysed or Canada-adjusted (fortified milk,
  cheddar grades, poutine, bannock, traditional foods). Nutrients are per 100 g
  of edible portion. Portions come from `Measure_Weight_Conversion.csv`, type 6
  (user-defined) only: in the 2026 edition the value is the measure's weight in
  grams, not the 2015 factor ×100. Refuse (3) and yield (9) rows aren't portions.
  Bundled and wiped on re-import like USDA, never preserved.
- **Search online** (`lib/food-online.ts`), only when tapped: Open Food Facts
  (`search.openfoodfacts.org`, millions of products incl. Canada; ODbL, so
  only the one picked is kept, as with barcodes) and USDA FoodData Central
  branded foods (public domain; `DEMO_KEY` until it is rate-limited, then the
  screen offers to save a free api.data.gov key in SecureStore). Each source
  fails on its own with one sentence. A picked food is saved as
  `open_food_facts` or `usda_branded`, both preserved across re-imports.

### Portions, saved meals and next-weight suggestions

- **Household portions** (`lib/portions.ts`): `foods.portions` holds USDA's
  portions (`[{label, grams}]`, from the SR Legacy, Foundation and FNDDS bulk
  JSON via `build-food-db.mjs --portions-file=…`; survey bookkeeping like
  "Quantity not specified" or "Guideline amount…" is dropped). Offered only for
  per-100 g foods. A log stores the count, the grams in one and the label
  (`g · 1 egg`); `asLogged()` scales by the log's own size, so editing stays
  right.
- **Saved meals** (`lib/saved-meals.ts`, settings key `saved_meals`): a snapshot
  of the logs it was saved from, not a link to the foods; unknown macros stay
  unknown. In settings, so it exports and restores.
- **Next weight** (`lib/progression.ts`): from the last four sessions of an
  exercise (`recentPerformances`, dense-ranked blocks). All working sets at the
  top weight hit the target (routine's, else last time's first set) → +1 step
  (5 lb; 2.5 kg, 2 kg on dumbbells); short → hold; same weight three times with
  total reps not rising → about −10%; bodyweight → +1 rep. Suggestion only:
  pre-fill is unchanged, USE fills the unticked sets.

### Importing from other apps

- Workouts: Hevy CSV, **Strong** CSV (semicolon files, `W` warm-ups, rest-timer
  rows skipped; asks kg or lb when the file does not say), any CSV of sets,
  openGym/own JSON.
- Food diaries (`lib/import/food-diary.ts`, `db/import-food.ts`):
  **Cronometer** "Food & Recipe Entries" per food; **MyFitnessPal** "Nutrition
  Summary" per meal (its export has no foods). Unknown macros stay unknown;
  re-importing adds nothing; imported meals are not pushed to Health Connect.

### Programs, deloads and the lighter-session nudge

- `lib/programs.ts`: PPL (6 days), Upper/Lower (4), 5/3/1 (4) and Full body
  3×/week. Applying one (`db/program-queries.ts`) makes ordinary routines
  ("PPL · Push"), writes the weekly schedule (other days rest) and saves
  `program` in settings (exports and restores). Week 1 is this week's Monday.
- Deload: every 4th week by default (4/5/6 choosable), 5/3/1's own week 4.
  In a deload week a programme routine's suggestion becomes ~90% of last top
  weight and about half the sets. 5/3/1 main lifts get the wave from the
  training max (cycle TM +5 lb/2.5 kg upper, +10 lb/5 kg lower), set by set;
  USE fills the open sets in order. Pre-fill from last time never changes.
- On a poor or bad readiness estimate, Train offers "Go lighter" for today's
  planned routine (session id kept in `light_sessions`); "Train as planned" is
  one tap. No readiness score, no nudge.

### Body measurements

`body_measurements` (migration 0013): one row per site (waist, chest, arms,
thighs, hips, neck) per entry, in `in` or `cm` as typed; shown in the unit that
follows Settings (lb → in, kg → cm). A blank site is not stored. A trend needs
two entries; one shows "One more entry for a trend". Then vs now pairs a
progress photo with a measurement on the same local day (front pose first)
and needs two such days. In export/backup as `body_measurements`, and in the
coach summary. Logic in `lib/measurements.ts`, screen `app/home/measurements.tsx`
(from Weight).

### Picking today's workout (Train → Pick today's workout)

- Choose a split (Push, Pull, Upper, Lower, Full body, Arms, Chest & back,
  Shoulders & arms, Glutes & hamstrings, Core, Coach's pick), 4/6/8/10
  exercises, and equipment (Full gym, Dumbbells, Home, Bodyweight). The
  choices are remembered.
- `lib/workout-pick.ts` (pure) narrows the library to strength exercises that
  fit, at most 60, round-robin across the split's muscles, familiar lifts and
  compounds first. Each gets a ref (`e1`…); the model answers with refs, and
  `parsePick` drops any it was not given, so it cannot invent an exercise.
- **Gemini first, always.** `lib/workout-pick-client.ts` asks Gemini when it is
  the coach's provider or a separate Gemini key has been saved on the picker
  screen (SecureStore `bitfit_gemini_api_key`, read back like the coach key).
  Then the coach's own provider. Then `offlinePick`, the app's own rules (most
  rested muscles first), so the button always produces a workout, and the
  screen says which happened. A short model answer is topped up from the
  offline pick. If Gemini answers 404 (a retired model name), the client reads
  Google's model list and retries once on the newest Flash.
- The prompt carries recent sets and days since each muscle, and active
  injuries only if the user has chosen to tell the coach. Same limits as the
  coach: no diagnosis, no rehab, and it may say a normal session is fine.
- Start saves the pick as a routine and opens it like any other, so last
  time's weights pre-fill.

### Logging a meal with AI

Fuel's first action is **AI**, with two ways in:

- **Describe** — type what you ate ("3 eggs, 2 toast, 50 g cottage cheese") and
  the model returns items with macros.
- **Photo** — photograph the plate and the model estimates from that.

Both use the user's own key via `lib/ai-food-client.ts`; the request goes
straight to their provider, as every other AI call does.

**Everything it produces is an estimate, and the app says so.** A model guessing
a portion size from a photo, or from "some cottage cheese", is not measuring
anything. Per CLAUDE.md nothing is saved until the user has seen the numbers on
an editable list, the screen is headed `ESTIMATE — CHECK IT`, and every row
carries an `estimated` flag so nothing downstream can forget.

`lib/ai-food.ts` is pure — prompt in, parsed items out — because a model will
eventually return something malformed and the answer has to be "I couldn't read
that", never a plate of zeroes. What it guarantees, each tested and
mutation-checked:

- A row with no name or no calories is **dropped**, not logged as 0.
- A macro the model could not estimate stays `null`. Negative, non-numeric and
  absurd values (a single item over 20,000 kcal) are rejected the same way.
- Totals skip a macro nothing supplied rather than reporting `0 g`.
- Unparseable output is reported as unreadable, with the raw reply kept, and the
  user is pointed at the manual form.
- A markdown fence or a leading sentence is stripped, because models add both
  despite being told not to.

The meal is chosen from the time of day, so a morning entry lands in Breakfast.

**Vision.** `ChatMessage` takes an optional image, sent as content blocks
(Anthropic), `image_url` parts (OpenAI-compatible) or `inline_data` (Gemini).
`VISION_PROVIDERS` names the three that can actually see one; picking Photo on
OpenRouter, Hugging Face or a custom endpoint says so rather than sending a
photo that gets silently dropped and asking the model to describe it.

**Macros are nullable.** `food_logs.protein/fat/carb` used to be
`NOT NULL DEFAULT 0`, so a macro nobody estimated read as "this meal had no
fat". They are now nullable: `null` is "nobody knows", `0` is "the food has
none". Migration `0007` rebuilds the table and puts the truth back into rows the
AI estimator wrote, which recorded the unestimated macros in their note.

A day's total is the sum of what is known, and `DayFuelSummary.partial` flags
any macro where at least one log had no figure. Fuel shows that as a leading
`+`, so the number reads as a floor rather than a complete total, and an
individual log with an unknown macro shows a dash.

### Recipes

The AI screen's third mode. Up to five photos — a page, a packet, the pan — read
as **one** recipe, so an ingredient appearing in two photos is not counted
twice, or a link to a recipe page. Ingredients come back per serving, using the
serving count the user gives, so one serving is what gets logged. The link
prompt tells the model to say it could not open the page rather than answering
from memory of a similar recipe, which would be a recipe the user never chose.

### Hugging Face models

Hugging Face hosts hundreds of thousands of models and the set its router can
actually serve changes weekly, so there is no hardcoded list. `lib/hf-models.ts`
asks the router at open time and `components/HfModelPicker.tsx` makes it
searchable. Sending the user's token returns what *they* can reach, which is
the more useful answer. The model field stays typeable, so failing to load the
list costs a convenience, not the feature.

### The app icon

The logo is a hand-drawn sprite in `scripts/build-icons.py`, which renders every
icon size from it at whole-number scales and keeps the adaptive foreground
inside Android's safe circle.

### Importing a history from another app

Settings → **Import exercises**. Three shapes: Hevy's CSV, a generic CSV with a
date and an exercise column, and a JSON export (this app's, or an array of
sets).

`lib/import/parse.ts` is pure — text in, rows out — and holds a hand-written
CSV reader, because quoted fields, doubled quotes, embedded newlines and
Excel's BOM all appear in real exports. What it guarantees, each tested and
mutation-checked:

- A row that cannot be read is **reported with its line number and reason**,
  never silently dropped. An importer that quietly loses half a training
  history is worse than one that refuses the file.
- A field that is absent stays `null` — an unsupplied weight or RPE is not 0.
- The weight unit comes from the column name (`weight_kg` / `weight_lbs`) or a
  unit column, and is left `null` rather than assumed.
- A slashed date is resolved when one field is over 12; otherwise the US
  reading is taken, which is what these exports use.

The screen reads the file and shows what it found — set count, exercises, days,
and every unreadable row — before anything is written. A history import is not
reversible from inside the app.

`db/import-sets.ts` writes it: one completed session per imported day, so the
muscle map, history and PRs see the same shape as sets logged in the app. An
exercise the library does not have is **created**, not dropped, with no muscles
attached — guessing them would colour the muscle map with training that may not
have happened. Sessions carry an `[imported YYYY-MM-DD]` marker, so running the
same file twice leaves the second run alone rather than doubling the history.

### Sharing a food back

A custom food can be offered to the shared database. There is no server and
there should not be a secret in a sideloaded app, so `lib/community-food.ts`
posts nothing: it builds a pre-filled GitHub issue and opens it in the browser,
and the user submits it under their own account. Nothing leaves the phone until
they press the button on GitHub, and it is opt-in per food.

The payload is built field by field rather than spread from the row, so a
future column on `foods` cannot start leaking into a public issue just by
existing. Tested: the local photo path, internal ids and any unrecognised
nutrient key stay out, and an unknown nutrient is sent as `null` rather than 0.

### Identifying equipment from a photo

Exercise library → **Add exercise**. Photograph the machine and the model says
what it is, which muscles it works, and how to use it. It fills the form in; it
saves nothing. A model looking at an unfamiliar machine can be confidently
wrong, and a wrongly tagged exercise colours the wrong muscles on the map.

`lib/ai-exercise.ts` is pure and holds the part that matters: **mapping the
model's muscle names onto the app's 17 groups**. A model will answer
"pectoralis major", "rear delts" or "gastrocnemius"; the map has artwork for a
closed list and a free-text muscle would simply never light up. Synonyms are
mapped, anything unmappable is **reported to the user, not dropped silently**,
and a muscle cannot end up in both the primary and secondary list.

`gluteus medius` maps to `abductors`, not `glutes` — they are different regions
on the map and colouring the wrong one is worse than colouring neither.

### openGym backups

openGym writes its own shape and needs its own reader (`lib/import/opengym.ts`):

```
{ unit: "lb",
  customEx: [{ id, n, ... }],
  workouts: [{ d: "2024-06-24", start, name,
               entries: [{ id, sets: [{ w, r, done }] }] }] }
```

Two awkward parts:

- **An entry names its exercise by id, not by name.** Custom exercises are
  defined in `customEx`; the built-in ones reference openGym's own catalogue,
  which the backup does not contain. Those import as `openGym 0218` so the
  sets, dates, weights and reps — the part worth having — are not thrown away
  over a missing label. The import screen says how many came in numbered.
- **The weight unit is one top-level setting**, not per set.

Sets with `done: false` are planned-but-not-performed and are skipped:
importing them would invent training that did not happen.

Checked against a real 736 KB backup: 4,263 sets over 196 days, nothing
skipped, 31 of 114 exercises named from `customEx`.

### Privacy & Health Connect compliance

- Policy: `docs/privacy-policy.md`. In-app screen: `app/settings/privacy.tsx`,
  linked from Settings and from the Steps card's connect prompt.
- Keep the policy true to the code. It states there is no backend, no analytics
  and no telemetry, and that the only outbound calls are Open Food Facts
  (barcode only), the AI provider the user configured, and GitHub for exercise
  images. Adding a network call means updating that document.
- `components/StepsCard.tsx` explains before requesting, the same pattern the
  rest timer uses for notifications. A permission sheet with no preamble gets
  declined.

**Still outstanding for Google Play.** Health Connect access on Play needs a
data-access declaration, which requires a *publicly hosted* privacy policy URL
and a working in-app rationale screen:

1. Host `docs/privacy-policy.md` at a public URL and point `POLICY_URL` in
   `app/settings/privacy.tsx` at it. It currently links to the file on GitHub,
   which works but is not a proper policy page.
2. The `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` intent filter is
   declared by the library's config plugin and points at MainActivity, but
   **nothing handles the intent** — tapping "privacy policy" inside the Health
   Connect dialog opens the app on Home. Routing it to `/settings/privacy` needs
   native work: the intent carries an action and no URI, so Expo Router cannot
   see it. A small config plugin or native module is required.
3. Check Google's current Health Connect policy for the declaration form and
   review process before submitting.

### Health (Health Connect)

- Entry point: `lib/health/` — import `health` from `lib/health`, never a platform SDK
- `types.ts` is the `HealthProvider` interface (`readDays()` / `writeEntries()`);
  `health-connect.ts` is the Android implementation, `unavailable.ts` the fallback
  for iOS and web until HealthKit lands
- `index.ts` requires the Android module **lazily**. `react-native-health-connect`
  resolves its native module with `TurboModuleRegistry.getEnforcing` at import
  time, which throws on iOS, web and Expo Go — a static import crashes the app at
  launch. Keep the lazy require and its try/catch.
- `app.json` needs both the `react-native-health-connect` plugin **and** the
  `android.permission.health.*` entries. The config plugin only adds the
  permission-rationale intent filters; it does not declare permissions, so reads
  fail silently at runtime without them. Adding a record type means adding its
  permission here too.
- A day's metric is `number | null`: `null` means no reading was taken, `0` means
  it was read and was zero. `components/StepsCard.tsx` renders those differently
  and must keep doing so — see the empty-state table in `CLAUDE.md`.
- Local calendar days come from `lib/health/dates.ts`. Use it rather than
  `toISOString()`, which is UTC and shifts the day boundary west of Greenwich.

### Onboarding and body data

- Settings keys: `onboarding_complete`, `sex`, `birthday`, `height_cm`, `units`
- `lib/body.ts` — age, unit conversion, Mifflin–St Jeor BMR, TDEE and the target
  suggestions. The calorie floor depends on it.
- Gate: `components/OnboardingGate.tsx` → `app/onboarding/index.tsx`
  (Basics → Goals → Done). Basics collects the imperial/metric choice, sex,
  birthday, height and weight.
- Birthday uses the OS date picker (`components/DateField.tsx`). `lib/birthday.ts`
  is pure and tested: it builds the ISO string from the **local** calendar, not
  `toISOString()`, and rejects dates that do not exist rather than letting `Date`
  roll `2026-02-31` into March.

**The pixel avatar is gone.** It was cosmetic, it did not look good at any size,
and the muscle map is the figure that means something because it is driven by
logged sets. `lib/avatar.ts` was split when it went: the palettes and body-type
metrics were deleted and the energy maths moved to `lib/body.ts`.

## Muscle man art and the Crawler style

- `python3 scripts/build-figure-3d.py` bakes the turnable figure, `python3 scripts/build-exercise-moves.py`
  the exercise animations. Both need numpy; their output is committed.
- `scripts/build-gear.py` bakes what he can wear (`scripts/gear.py`) into `lib/gear-layers/`, one layer per item, pose and exercise (2-3 min). Run it again after changing the sculpt or a movement.
- To add an item: model it in `gear.py`, bake it (`build-gear.py <item>`), then list it in `lib/game/gear.ts` and `lib/muscle-figure/dress.ts`.
  Change the sculpt or a movement and both versions need baking. Gear must never cover a whole muscle group.
- `lib/look.ts` is the switch and `lib/theme.ts` the two sets of greys. Heat colours, over-target red and the
  accent are the same in both.
- `assets/crawler/` holds the word art, chest, skull and torch: original art, generated for this app.
  The style is its own dungeon. Don't add names, characters, logos or lines from existing books or games.
