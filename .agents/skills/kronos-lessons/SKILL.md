---
name: kronos-lessons
description: Compact curated lessons learned from CodeRabbit PR reviews for KRONOS v2, plus strict self-maintenance rules for the Orchestrator (max 250 lines). ALWAYS load BEFORE coding in a new phase/chat, BEFORE opening a PR (Security Agent Pre-PR Gate), and AFTER resolving CodeRabbit findings.
---

# KRONOS v2 — Дестилирани Уроци от CodeRabbit (Institutional Memory)

## Протокол за Поддръжка (Задължителен за Оркестратора във всеки нов чат)

1. **Кога се обновява:** Веднага след приключване на всяко CodeRabbit PR ревю (след като потребителят е одобрил решенията точка по точка).
2. **Как се записва (Context Engineering):**
   - **НИКОГА** не копирай сурови коментари или дълги обяснения от CodeRabbit.
   - Дестилирай всеки повтаряем урок в **1 стегнат ред**: `- **[Област]** Не прави X -> Прави Y *(защо)*`.
   - Еднократни дребни печатни грешки **не** се записват.
3. **Твърд бюджет (<= 250 реда общо):**
   - Ако файлът наближи 250 реда, Оркестраторът го **компресира**: слива сходни правила и прехвърля механично проверимите правила директно в `scripts/verifyArchitecture.mjs`, `eslint.config.mjs` или Vitest тестове.
4. **Използване при нова фаза / нов чат:**
   - Оркестраторът включва в брийфа на всеки от 4-те worktree агента да прочете `AGENTS.md` и този файл преди писане на код.
   - `Security Agent` минава всички редове по-долу като **Pre-PR Gate** върху обединения diff преди отваряне на PR към CodeRabbit.

---

## Активни Уроци (Curated Checklist)

### Next.js 16 & CI
- **[Typecheck]** Не пускай само `tsc --noEmit` -> винаги `next typegen && tsc --noEmit` *(генерира `.next/types` за `LayoutProps`/`PageProps` при чист checkout/CI)*.
- **[Cache Components]** Не прилагай `<Suspense>` правилото към Route Handlers -> `<Suspense>` е задължително за `cookies()`/`headers()`/`searchParams` само при React рендериране (`page`/`layout`/RSC), докато `route.ts` и Server Actions ги `await`-ват директно *(избягва фалшиви архитектурни грешки)*.
- **[Segment Configs]** Не забравяй типови анотации и named exports при проверки за `dynamic`/`revalidate`/`fetchCache` -> блокирай `const`/`let`/`var` със или без `: Type` и `export { ... }` *(несъвместими с `cacheComponents: true`)*.
- **[Prerender Time & Nav]** Не чети `Date.now()` в RSC без `await connection()` вътре в `<Suspense>`, и не съчетавай `router.push()` + `router.refresh()` при промяна на auth cookies -> ползвай `await connection()` за runtime time и `window.location.assign(...)` / клиентски `ClientIntlProvider` *(предпазва от `blocking-prerender-current-time` и замръзнало `Rendering ...`)*.

### Архитектура & Граници
- **[Feature Boundaries]** Не проверявай само `@/features/*` алиаси -> нормализирай и относителните (`./`, `../`) импорти спрямо файла, за да не се заобикалят `index.ts`/`server.ts` *(предпазва клиентския bundle и рефакторинга)*.
- **[Path Canonicalization]** Не проверявай ненормализирани `@/` алиаси -> винаги `path.posix.normalize(...)` и блокирай `..` вътре в `@/` *(затваря path-traversal пробив като `@/features/a/../b/dal`)*.
- **[Client Barrel Isolation]** В `index.ts` (вкл. вложени `departments/<име>/index.ts`) не блокирай само собствения `server`/`dal/` -> забрани **директните** импорти към `server(.ts)` и `dal(/|$)` за **всеки** feature/department в `verifyArchitecture.mjs` *(транзитивните вериги през помощни модули се пазят от `import 'server-only'` при `next build`)*.
- **[File Size]** Не изключвай `.css` от лимита 300 реда -> прилагай го за `.ts`, `.tsx` и `.css` *(предотвратява монолитен `globals.css`)*.

### Multi-Agent & Worktrees
- **[Ownership Globs]** Не допускай припокриващи се пътища между агентите -> всяка зона трябва да е изцяло непресичаща се (`Testing` изключва `src/test/security/**`; `Backend` изключва `components/**` и `hooks/**` в `departments/**`) *(гарантира 0 merge конфликта)*.
- **[Worktree Sync]** Не разчитай само на `merge --ff-only` след GitHub squash-merge -> първо провери/бекъпни незапазена работа, после `ff-only` или `git switch -C`, и верифицирай SHA на 4-те клона *(0 загубени файлове)*.
- **[Post-Review Gate]** Дестилирай `kronos-lessons` + пусни Risk-Based Security delta одит (при код/SQL/скриптове) **преди** финалния `pnpm verify` и `push` *(атомарен проверен PR)*.

### Frontend *(добавяй само повтаряеми уроци от Фаза 1+)*
- **[i18n & A11y]** Не оставяй статична `metadata`, английски fallback етикети (`Spinner`/`Modal`/`Button`) или тиктакащ брояч вътре в `role="alert"` -> ползвай `generateMetadata` + `next-intl` етикети, отделен не-assertive брояч и focus trap в модали *(пълна достъпност и 4-езичен паритет)*.
- **[Form Errors]** Не оставяй стари грешки на екрана след редакция -> изчиствай `errorMessage` при промяна на полетата и свързвай валидационните грешки с `aria-invalid` + `aria-describedby` *(ясно UX и screen-reader поведение)*.
- **[Modal Focus]** Не включвай `onClose` callback в зависимостите на `useEffect` за focus trap/възстановяване -> пази `onClose` в `ref` и оставяй ефекта зависим само от `[open]` *(родителски re-render не връща фокуса извън отворен модал)*.

### Backend *(добавяй само повтаряеми уроци от Фаза 1+)*
- **[Header Scrubbing]** Не трий `x-nextjs-request-id` и `x-nextjs-html-request-id` в `src/proxy.ts` -> включи ги в allowlist-а заедно с `x-forwarded-*` / `x-real-ip` *(запазва Next.js 16 trace контекста, докато блокира `x-middleware-*`)*.
- **[Cookie Cache]** Не игнорирай `headers` аргумента в `@supabase/ssr` `setAll` и не връщай auth отговори без `Cache-Control: private, no-store` -> копирай и бисквитките, и `no-store` заглавията при redirect/JSON *(предотвратява кеширане на `Set-Cookie` от споделен кеш)*.
- **[Env Decoupling]** Не позволявай празен незадължителен AI ключ (`OPENROUTER_API_KEY=""`) да срива `getServerEnv()` -> нормализирай празните опционални низове до `undefined` и изисквай AI ключове само при AI заявки *(гарантира Graceful Degradation за Auth/PIN/Documents)*.
- **[Supabase Schema]** Не оставяй нови таблици без `GRANT` (под RLS), trigger функции за `auth.users` без закачен тригер или денормализиран `collection_id` без съставен FK `ON UPDATE CASCADE` -> описвай правата, тригерите за събития в `auth.users` и референциите изрично в миграцията *(избягва `permission denied` и stale RAG резултати)*.
- **[Secondary Errors]** Не игнорирай `error` от повторно/резервно DB четене след отказан RPC (`.maybeSingle()`) -> при DB грешка хвърляй системна грешка (`500` retry), вместо да маскираш с бизнес състояние като `PIN_LOCKED` *(предотвратява фалшиви безсрочни заключвания)*.

### Security & Testing *(добавяй само повтаряеми уроци от Фаза 1+)*
- **[Atomic Lockout]** Не разчитай на lock проверка само в началото на DAL метода и не чети `clock_timestamp()` преди `FOR UPDATE` -> заключвай реда в SQL преди `clock_timestamp()` и в `reset_pin_failures` обновявай само при активен unlock (`WHERE pin_locked_until IS NULL OR pin_locked_until <= clock_timestamp()`) *(затваря race conditions)*.
- **[Test Isolation]** Не оставяй тестовете зависими от наследени `.env` стойности -> в `stubTestEnv()` задавай или изчиствай изрично и опционалните променливи и `SUPABASE_STORAGE_BUCKET` *(100% детерминизъм в CI и локално)*.
