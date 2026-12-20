import {
  Cpu,
  Database,
  Monitor,
  Moon,
  RefreshCw,
  Server,
  ShieldCheck,
  Sun,
} from 'lucide-react'
import { fetchHealth, fetchVerificationHealth, useApi } from '../api'
import { useTheme, type ThemeMode } from '../store/themeStore'
import {
  ErrorState,
  GlassCard,
  InfoCallout,
  PageHeader,
  Skeleton,
  StatusPill,
} from '../components/ui'

function providerTone(status?: string): 'mint' | 'amber' | 'rose' | 'neutral' {
  if (status === 'available') return 'mint'
  if (status === 'mock') return 'amber'
  if (status === 'unavailable') return 'rose'
  return 'neutral'
}

function providerLabel(status?: string): string {
  if (status === 'available') return 'Online'
  if (status === 'mock') return 'Mock mode'
  if (status === 'unavailable') return 'Offline'
  return 'Unknown'
}

const APPEARANCE_OPTIONS: Array<{
  value: ThemeMode
  label: string
  description: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  {
    value: 'dark',
    label: 'Dark',
    description: 'Signature AMYPO dark slate canvas with subtle neon accents.',
    icon: Moon,
  },
  {
    value: 'light',
    label: 'Light',
    description: 'High-contrast light workspace tuned for bright environments.',
    icon: Sun,
  },
  {
    value: 'system',
    label: 'System',
    description: 'Automatically follows your Windows operating-system theme.',
    icon: Monitor,
  },
]

export function Settings({ onRefreshGlobal }: { onRefreshGlobal?: () => void }) {
  const { mode, resolvedTheme, systemTheme, setMode } = useTheme()
  const health = useApi(fetchHealth)
  const vHealth = useApi(fetchVerificationHealth)

  const handleRefresh = () => {
    health.reload()
    vHealth.reload()
    onRefreshGlobal?.()
  }

  return (
    <div className="page-enter space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Settings & System Health"
        description="Read-only runtime diagnostics reported by the FastAPI backend. Configuration is managed server-side via environment variables (.env)."
        actions={
          <button type="button" onClick={handleRefresh} className="btn-secondary">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh diagnostics
          </button>
        }
      />

      {health.error && (
        <ErrorState
          title="Health endpoint unreachable"
          message={health.error}
          onRetry={handleRefresh}
        />
      )}

      {/* Appearance */}
      <GlassCard className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">Appearance</h2>
            <p className="mt-0.5 text-[12.5px] text-ink-2">
              Choose how AMYPO looks on this device. Preferences are saved automatically in your browser.
            </p>
          </div>
          <StatusPill tone="cyan" dot className="self-start sm:self-center">
            {mode === 'system'
              ? `System (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})`
              : mode === 'dark'
                ? 'Dark active'
                : 'Light active'}
          </StatusPill>
        </div>

        <div
          role="radiogroup"
          aria-label="Appearance theme"
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {APPEARANCE_OPTIONS.map((option) => {
            const Icon = option.icon
            const active = mode === option.value
            const subtitle =
              option.value === 'system'
                ? `${option.description} Currently ${systemTheme === 'dark' ? 'Dark' : 'Light'}.`
                : option.description
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMode(option.value)}
                className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-cyan/45 bg-cyan/10 shadow-[inset_0_0_0_1px_var(--cyan-border)]'
                    : 'border-ink-2/16 bg-recessed/45 hover:border-ink-2/30 hover:bg-sheen/[0.04]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                      active
                        ? 'border-cyan/35 bg-cyan/16 text-cyan'
                        : 'border-ink-2/18 bg-panel/60 text-ink-2'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  {active && (
                    <span className="rounded-full border border-cyan/30 bg-cyan/12 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-cyan">
                      Active
                    </span>
                  )}
                </div>
                <span className="mt-3 text-[13.5px] font-semibold text-ink">{option.label}</span>
                <span className="mt-1 text-[12px] leading-relaxed text-ink-2">{subtitle}</span>
              </button>
            )
          })}
        </div>
      </GlassCard>

      {/* Provider cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <GlassCard className="p-5">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan/24 bg-cyan/10 text-cyan">
              <Cpu className="h-5 w-5" />
            </span>
            {health.loading ? (
              <Skeleton className="h-5 w-20 rounded-full" />
            ) : (
              <StatusPill tone={providerTone(health.data?.providers.llm_status)} dot>
                {providerLabel(health.data?.providers.llm_status)}
              </StatusPill>
            )}
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            LLM Provider
          </p>
          <h2 className="mt-1 text-[17px] font-semibold text-ink">
            {health.loading ? 'Checking…' : health.data?.providers.llm_provider ?? '—'}
          </h2>
          <p className="mt-1 inline-block rounded-md border border-ink-2/14 bg-recessed/60 px-2 py-0.5 font-mono text-[12px] text-ink-mid">
            {health.data?.providers.llm_model ?? '—'}
          </p>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet/24 bg-violet/10 text-violet-text">
              <Server className="h-5 w-5" />
            </span>
            {health.loading ? (
              <Skeleton className="h-5 w-20 rounded-full" />
            ) : (
              <StatusPill tone={providerTone(health.data?.providers.embedding_status)} dot>
                {providerLabel(health.data?.providers.embedding_status)}
              </StatusPill>
            )}
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Embedding Provider
          </p>
          <h2 className="mt-1 text-[17px] font-semibold text-ink">
            {health.loading ? 'Checking…' : health.data?.providers.embedding_provider ?? '—'}
          </h2>
          <p className="mt-1 inline-block rounded-md border border-ink-2/14 bg-recessed/60 px-2 py-0.5 font-mono text-[12px] text-ink-mid">
            {health.data?.providers.embedding_model ?? '—'}
          </p>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-mint/24 bg-mint/10 text-mint">
              <Database className="h-5 w-5" />
            </span>
            <StatusPill tone={health.data?.database === 'ok' ? 'mint' : 'rose'} dot>
              {health.data?.database === 'ok' ? 'Connected' : health.loading ? 'Checking' : 'Error'}
            </StatusPill>
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Persistence Layer
          </p>
          <h2 className="mt-1 text-[17px] font-semibold text-ink">
            SQLite Database (WAL)
          </h2>
          <p className="mt-1 text-[12.5px] text-ink-2">
            Persists generation runs, accepted/rejected candidates, RAG evidence, background jobs, assessments, verification reports, claim history, and repairs.
          </p>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan/24 bg-cyan/10 text-cyan">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <StatusPill tone={vHealth.data?.status === 'available' ? 'mint' : 'neutral'} dot>
              {vHealth.data?.status ?? (vHealth.loading ? 'Checking' : 'Unavailable')}
            </StatusPill>
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Verification Subsystem (PS2)
          </p>
          <h2 className="mt-1 text-[17px] font-semibold text-ink">
            {vHealth.data ? `Mode: ${vHealth.data.mode}` : '—'}
          </h2>
          <p className="mt-1 text-[12.5px] text-ink-2">
            Official PS2 aliases supported:{' '}
            <strong className="text-ink">
              {vHealth.data?.official_ps2_aliases_supported ? 'Yes (response_text / source_context)' : 'Checking…'}
            </strong>
          </p>
        </GlassCard>
      </div>

      {/* Read-only runtime config table */}
      <GlassCard className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-2/14 px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">Runtime Metadata</h2>
            <p className="mt-0.5 text-[12px] text-ink-2">
              Live values returned by <code>GET /api/v1/health</code>.
            </p>
          </div>
          <StatusPill tone="neutral">Read only</StatusPill>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-ink-2/12 bg-recessed/45 text-[11px] uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-5 py-3">Key</th>
                <th className="px-5 py-3">Value</th>
                <th className="px-5 py-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-2/10">
              {[
                ['API_VERSION', health.data?.version ?? '—', 'FastAPI service version'],
                ['ENVIRONMENT', health.data?.environment ?? '—', 'Active runtime environment'],
                ['RELEASE_PHASE', health.data?.phase ?? '—', 'Platform release descriptor'],
                ['AUTH_ENABLED', health.data ? String(health.data.auth_enabled ?? false) : '—', 'Optional bcrypt+HS256 RBAC enforcement'],
                ['RATE_LIMIT_ENABLED', health.data ? String(health.data.rate_limit_enabled ?? false) : '—', 'Per-client sliding-window rate limiter'],
                ['LLM_PROVIDER', health.data?.providers.llm_provider ?? '—', 'Active language model backend'],
                ['LLM_MODEL', health.data?.providers.llm_model ?? '—', 'Configured generation model identifier'],
                ['EMBEDDING_PROVIDER', health.data?.providers.embedding_provider ?? '—', 'Active embedding backend'],
                ['EMBEDDING_MODEL', health.data?.providers.embedding_model ?? '—', 'Configured embedding model identifier'],
                ['DATABASE_STATUS', health.data?.database ?? '—', 'Live SQLite connectivity probe'],
              ].map(([key, value, desc]) => (
                <tr key={key}>
                  <td className="px-5 py-3 font-mono text-[12px] text-cyan/90">{key}</td>
                  <td className="px-5 py-3 font-mono text-[12px] text-ink">{value}</td>
                  <td className="px-5 py-3 text-ink-2">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      <InfoCallout tone="violet" title="Remaining Architectural Notes">
        <ul className="mt-1 list-disc space-y-1 pl-4 text-[12.5px]">
          <li><code>mock</code> provider mode is strictly for deterministic testing and offline demos — set <code>LLM_PROVIDER=ollama</code> for local open-weight model inference.</li>
          <li><code>AUTH_ENABLED</code> defaults to <code>false</code> for backward compatibility with unauthenticated PS8/PS2 evaluations; enable it in multi-user deployments with a strong <code>SECRET_KEY</code>.</li>
          <li>Generated coding questions are validated structurally/syntactically; untrusted user code is never executed directly on the host machine.</li>
          <li>All verification reliability scores and NLI outputs are uncalibrated heuristic indicators, not statistically calibrated truth probabilities.</li>
        </ul>
      </InfoCallout>
    </div>
  )
}
