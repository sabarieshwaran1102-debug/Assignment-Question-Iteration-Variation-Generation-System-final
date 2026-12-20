import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Download,
  FileText,
  ListChecks,
  TextCursorInput,
} from 'lucide-react'
import {
  buildAssessment,
  fetchAssessmentById,
  fetchAssessments,
  fetchDomains,
  updateAssessment,
  useApi,
} from '../api'
import type {
  AssessmentQuestion,
  AssessmentQuestionType,
  AssessmentResponse,
} from '../api'
import {
  CopyButton,
  DomainBadge,
  ErrorState,
  GlassCard,
  PageHeader,
  Spinner,
  StatusPill,
  parseMcqOptions,
} from '../components/ui'
import { useToast } from '../components/Toast'
import { downloadTextFile, escapeCsvCell } from '../store/sessionStore'

const BLOOM_LEVELS = [
  'Remember',
  'Understand',
  'Apply',
  'Analyze',
  'Evaluate',
  'Create',
]

const QUESTION_TYPE_OPTIONS: {
  id: AssessmentQuestionType
  label: string
  description: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  { id: 'mcq', label: 'MCQ', description: 'Multiple-choice items', icon: ListChecks },
  { id: 'fill_blank', label: 'Fill in Blank', description: 'Concise recall prompts', icon: TextCursorInput },
  { id: 'coding', label: 'Coding', description: 'Implementation problems', icon: Code2 },
  { id: 'descriptive', label: 'Descriptive', description: 'Structured written answers', icon: FileText },
]

function diffBucket(difficulty: number): 'easy' | 'medium' | 'hard' {
  if (difficulty <= 0.4) return 'easy'
  if (difficulty <= 0.7) return 'medium'
  return 'hard'
}

export function Assessments({
  onAssessmentComplete,
}: {
  onAssessmentComplete: (assessment: AssessmentResponse) => void
}) {
  const toast = useToast()
  const { data: domainsData } = useApi(fetchDomains)
  const savedAssessmentsApi = useApi(() => fetchAssessments(1, 20))
  const domains = domainsData?.domains ?? []

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [title, setTitle] = useState('')
  const [domain, setDomain] = useState('Physics')
  const [topic, setTopic] = useState('Kinematics')
  const [totalQuestions, setTotalQuestions] = useState(12)
  const [bloomLevel, setBloomLevel] = useState('Apply')
  const [learningObjective, setLearningObjective] = useState('')
  const [easy, setEasy] = useState(34)
  const [medium, setMedium] = useState(33)
  const hard = Math.max(0, 100 - easy - medium)
  const [selectedTypes, setSelectedTypes] = useState<AssessmentQuestionType[]>([
    'mcq',
    'fill_blank',
    'descriptive',
  ])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AssessmentResponse | null>(null)

  const [levelFilter, setLevelFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [expanded, setExpanded] = useState<Set<number>>(new Set())

  const distValid = easy >= 0 && medium >= 0 && hard >= 0 && easy + medium + hard === 100

  const toggleType = (id: AssessmentQuestionType) => {
    setSelectedTypes((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const toggleExpand = (num: number) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(num)) next.delete(num)
      else next.add(num)
      return next
    })
  }

  const handleBuild = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!topic.trim()) {
      setError('Topic is required.')
      return
    }
    if (!distValid) {
      setError('Difficulty distribution must total 100%.')
      return
    }
    if (selectedTypes.length === 0) {
      setError('Select at least one question type.')
      return
    }
    if (totalQuestions < 1 || totalQuestions > 100) {
      setError('Total questions must be between 1 and 100.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const res = await buildAssessment({
        title: title.trim() || undefined,
        domain,
        topic: topic.trim(),
        total_questions: totalQuestions,
        difficulty_distribution: {
          easy: Number((easy / 100).toFixed(4)),
          medium: Number((medium / 100).toFixed(4)),
          hard: Number((hard / 100).toFixed(4)),
        },
        question_types: selectedTypes,
        learning_objective: learningObjective.trim() || null,
        bloom_level: bloomLevel,
      })
      const qs = res.questions ?? []
      setResult(res)
      setExpanded(new Set(qs.slice(0, 2).map((q, i) => q.number ?? q.position ?? i + 1)))
      setLevelFilter('all')
      setTypeFilter('all')
      setStep(2)
      onAssessmentComplete(res)
      savedAssessmentsApi.reload()
      toast.success(
        'Assessment saved',
        `${res.total_questions} questions persisted for ${res.topic}.`,
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Assessment generation failed.'
      setError(msg)
      toast.error('Assessment build failed', msg)
    } finally {
      setLoading(false)
    }
  }

  const handleReopenAssessment = async (id: string) => {
    try {
      const loaded = await fetchAssessmentById(id)
      const qs = loaded.questions ?? []
      setResult(loaded)
      setExpanded(new Set(qs.slice(0, 2).map((q, i) => q.number ?? q.position ?? i + 1)))
      setLevelFilter('all')
      setTypeFilter('all')
      setStep(2)
      toast.info('Assessment opened', loaded.title || loaded.topic)
    } catch (err) {
      toast.error('Failed to open assessment', err instanceof Error ? err.message : 'Error loading assessment.')
    }
  }

  const handleApproveAssessment = async () => {
    if (!result) return
    try {
      const updated = await updateAssessment(result.id, { approval_status: 'approved' })
      setResult(updated)
      savedAssessmentsApi.reload()
      toast.success('Assessment approved', `Marked ${updated.title || updated.topic} as approved.`)
    } catch (err) {
      toast.error('Approval failed', err instanceof Error ? err.message : 'Could not update assessment.')
    }
  }

  const filteredQuestions = useMemo(() => {
    if (!result) return []
    return (result.questions ?? []).filter((q) => {
      if (levelFilter !== 'all' && diffBucket(q.difficulty) !== levelFilter) return false
      if (typeFilter !== 'all' && q.question_type !== typeFilter) return false
      return true
    })
  }, [result, levelFilter, typeFilter])

  const exportJson = () => {
    if (!result) return
    downloadTextFile(
      `amypo-assessment-${result.domain.toLowerCase().replace(/\s+/g, '-')}.json`,
      JSON.stringify(result, null, 2),
      'application/json',
    )
    toast.info('Downloaded JSON', `Assessment ${result.id.slice(0, 8)} exported.`)
  }

  const exportCsv = () => {
    if (!result) return
    const qs = result.questions ?? []
    const header = 'number,question_type,question,options,answer_key,difficulty,topic'
    const rows = qs.map((q, i) => {
      const opts = parseMcqOptions(q.options)
      return [
        q.number ?? (q.position !== undefined ? q.position + 1 : i + 1),
        escapeCsvCell(q.question_type),
        escapeCsvCell(q.question),
        escapeCsvCell(opts.join(' | ')),
        escapeCsvCell(q.answer_key),
        q.difficulty,
        escapeCsvCell(q.topic ?? result.topic),
      ].join(',')
    })
    downloadTextFile(
      `amypo-assessment-${result.domain.toLowerCase().replace(/\s+/g, '-')}.csv`,
      [header, ...rows].join('\n'),
      'text/csv',
    )
    toast.info('Downloaded CSV', `${qs.length} rows exported.`)
  }

  return (
    <div className="page-enter space-y-6">
      <PageHeader
        eyebrow="Authoring"
        title="Assessment Builder"
        description="Construct structured, difficulty-balanced assessments across multiple question types via POST /api/v1/assessment."
      />

      {/* Stepper */}
      <div className="glass-panel flex items-center justify-center px-4 py-3.5 sm:px-6">
        <div className="flex w-full max-w-xl items-center">
          {(
            [
              { num: 1, label: 'Configure' },
              { num: 2, label: 'Preview' },
              { num: 3, label: 'Export' },
            ] as const
          ).map((item, idx) => {
            const active = step === item.num
            const done = step > item.num
            const clickable = item.num === 1 || Boolean(result)
            return (
              <div key={item.num} className="flex flex-1 items-center last:flex-none">
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && setStep(item.num)}
                  className="flex items-center gap-2.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold transition-colors ${
                      done
                        ? 'border-mint/40 bg-mint/15 text-mint'
                        : active
                          ? 'border-cyan/50 bg-cyan/15 text-cyan'
                          : 'border-ink-2/20 bg-recessed/50 text-ink-muted'
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : item.num}
                  </span>
                  <span
                    className={`text-[13px] font-medium ${
                      active || done ? 'text-ink' : 'text-ink-muted'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
                {idx < 2 && (
                  <div
                    className={`mx-3 h-px flex-1 ${
                      step > item.num ? 'bg-mint/45' : 'bg-ink-2/16'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {error && <ErrorState title="Assessment error" message={error} />}

      {/* Step 1: Configure */}
      {step === 1 && (
        <div className="mx-auto max-w-4xl space-y-6">
        <GlassCard className="p-5 sm:p-6">
          <form onSubmit={handleBuild} className="space-y-6">
            <div className="border-b border-ink-2/14 pb-3.5">
              <h2 className="text-[16px] font-semibold text-ink">
                Assessment Specification
              </h2>
              <p className="mt-0.5 text-[12.5px] text-ink-2">
                Define title, academic domain, topic, cognitive level, difficulty mix, and question formats. Saved automatically to SQLite.
              </p>
            </div>

            <div>
              <label htmlFor="assess-title" className="mb-1.5 block text-[12.5px] font-medium text-ink">
                Assessment title (optional)
              </label>
              <input
                id="assess-title"
                type="text"
                className="amypo-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Midterm Review — Kinematics"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="assess-domain"
                  className="mb-1.5 block text-[12.5px] font-medium text-ink"
                >
                  Academic domain
                </label>
                <select
                  id="assess-domain"
                  className="amypo-select"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                >
                  {(domains.length > 0
                    ? domains.map((d) => d.name)
                    : [
                        'Physics',
                        'Computer Science',
                        'Mathematics',
                        'Electrical Engineering',
                        'Chemistry',
                      ]
                  ).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="assess-topic"
                  className="mb-1.5 block text-[12.5px] font-medium text-ink"
                >
                  Topic
                </label>
                <input
                  id="assess-topic"
                  type="text"
                  className="amypo-input"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Kinematics, Sorting Algorithms, Stoichiometry"
                />
              </div>

              <div>
                <label
                  htmlFor="assess-total"
                  className="mb-1.5 block text-[12.5px] font-medium text-ink"
                >
                  Total questions (1–100)
                </label>
                <input
                  id="assess-total"
                  type="number"
                  min={1}
                  max={100}
                  className="amypo-input tabular-nums"
                  value={totalQuestions}
                  onChange={(e) => setTotalQuestions(Number(e.target.value))}
                />
              </div>

              <div>
                <label
                  htmlFor="assess-bloom"
                  className="mb-1.5 block text-[12.5px] font-medium text-ink"
                >
                  Bloom taxonomy level
                </label>
                <select
                  id="assess-bloom"
                  className="amypo-select"
                  value={bloomLevel}
                  onChange={(e) => setBloomLevel(e.target.value)}
                >
                  {BLOOM_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="assess-obj"
                  className="text-[12.5px] font-medium text-ink"
                >
                  Learning objective
                </label>
                <span className="text-[11px] text-ink-muted">Optional</span>
              </div>
              <textarea
                id="assess-obj"
                rows={2}
                className="amypo-textarea"
                value={learningObjective}
                onChange={(e) => setLearningObjective(e.target.value)}
                placeholder="Students should be able to…"
              />
            </div>

            {/* Difficulty distribution */}
            <div className="rounded-xl border border-ink-2/14 bg-recessed/45 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13.5px] font-semibold text-ink">
                    Difficulty Distribution
                  </h3>
                  <p className="mt-0.5 text-[12px] text-ink-2">
                    Fractions must sum to 100%. Hard adjusts automatically.
                  </p>
                </div>
                <StatusPill tone={distValid ? 'mint' : 'rose'}>
                  {distValid ? 'Total 100%' : `Total ${easy + medium + hard}%`}
                </StatusPill>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="dist-easy"
                    className="mb-1 block text-[12px] text-mint"
                  >
                    Easy (%)
                  </label>
                  <input
                    id="dist-easy"
                    type="number"
                    min={0}
                    max={100}
                    className="amypo-input tabular-nums"
                    value={easy}
                    onChange={(e) => setEasy(Math.max(0, Math.min(100, Number(e.target.value))))}
                  />
                </div>
                <div>
                  <label
                    htmlFor="dist-med"
                    className="mb-1 block text-[12px] text-amber"
                  >
                    Medium (%)
                  </label>
                  <input
                    id="dist-med"
                    type="number"
                    min={0}
                    max={100}
                    className="amypo-input tabular-nums"
                    value={medium}
                    onChange={(e) => setMedium(Math.max(0, Math.min(100, Number(e.target.value))))}
                  />
                </div>
                <div>
                  <label
                    htmlFor="dist-hard"
                    className="mb-1 block text-[12px] text-rose"
                  >
                    Hard (%)
                  </label>
                  <input
                    id="dist-hard"
                    type="number"
                    readOnly
                    className="amypo-input tabular-nums opacity-80"
                    value={hard}
                  />
                </div>
              </div>

              <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-ink-2/12">
                <div
                  className="bg-mint transition-all duration-200"
                  style={{ width: `${Math.min(100, easy)}%` }}
                />
                <div
                  className="bg-amber transition-all duration-200"
                  style={{ width: `${Math.min(100, medium)}%` }}
                />
                <div
                  className="bg-rose transition-all duration-200"
                  style={{ width: `${Math.min(100, hard)}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-[11.5px] text-ink-2">
                <span>Easy ~{Math.round((totalQuestions * easy) / 100)} items</span>
                <span>Medium ~{Math.round((totalQuestions * medium) / 100)} items</span>
                <span>Hard ~{Math.round((totalQuestions * hard) / 100)} items</span>
              </div>
            </div>

            {/* Question types */}
            <fieldset>
              <legend className="mb-2.5 text-[12.5px] font-medium text-ink">
                Included question types
              </legend>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {QUESTION_TYPE_OPTIONS.map((opt) => {
                  const Icon = opt.icon
                  const active = selectedTypes.includes(opt.id)
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleType(opt.id)}
                      aria-pressed={active}
                      className={`relative flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-cyan/40 bg-cyan/10 text-ink'
                          : 'border-ink-2/14 bg-recessed/45 text-ink-2 hover:border-ink-2/28'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <Icon
                          className={`h-4 w-4 ${active ? 'text-cyan' : 'text-ink-muted'}`}
                        />
                        {active && <CheckCircle2 className="h-3.5 w-3.5 text-cyan" />}
                      </div>
                      <span className="text-[13px] font-medium text-ink">
                        {opt.label}
                      </span>
                      <span className="text-[11px] text-ink-2">{opt.description}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={loading || !distValid || selectedTypes.length === 0}
                className="btn-primary px-6 py-2.5"
              >
                {loading ? (
                  <>
                    <Spinner className="h-4 w-4" />
                    Building assessment…
                  </>
                ) : (
                  <>
                    Build assessment
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </GlassCard>

        {(savedAssessmentsApi.data?.items?.length ?? 0) > 0 && (
          <GlassCard className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-ink-2/14 px-5 py-3.5">
              <div>
                <h3 className="text-[14.5px] font-semibold text-ink">Saved Assessments</h3>
                <p className="text-[12px] text-ink-2">Persisted in database — click Open to reload preview or export.</p>
              </div>
              <StatusPill tone="cyan">{savedAssessmentsApi.data?.total ?? 0}</StatusPill>
            </div>
            <div className="divide-y divide-ink-2/10">
              {savedAssessmentsApi.data?.items.slice(0, 6).map((item) => (
                <div key={item.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <DomainBadge domain={item.domain} />
                      <StatusPill tone={item.approval_status === 'approved' ? 'mint' : 'neutral'}>
                        {item.approval_status ?? 'draft'}
                      </StatusPill>
                    </div>
                    <p className="mt-1 truncate text-[13px] font-medium text-ink">
                      {item.title || item.topic}
                    </p>
                    <p className="text-[11.5px] text-ink-2">
                      {item.total_questions} questions · {item.question_types.join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReopenAssessment(item.id)}
                    className="btn-secondary shrink-0 px-3 py-1.5 text-[12px]"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          </GlassCard>
        )}
        </div>
      )}

      {/* Step 2: Preview */}
      {step === 2 && result && (
        <div className="space-y-4">
          <GlassCard className="p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <DomainBadge domain={result.domain} />
                  <StatusPill tone="neutral">{bloomLevel}</StatusPill>
                  <span className="font-mono text-[11px] text-ink-muted">
                    ID: {result.id.slice(0, 8)}
                  </span>
                </div>
                <h2 className="mt-2 text-[19px] font-semibold text-ink">
                  {result.topic}
                </h2>
                <p className="mt-1 text-[13px] text-ink-2">
                  {result.total_questions} total questions ·{' '}
                  {result.difficulty_counts.easy} easy ·{' '}
                  {result.difficulty_counts.medium} medium ·{' '}
                  {result.difficulty_counts.hard} hard
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleApproveAssessment}
                  disabled={result.approval_status === 'approved'}
                  className="btn-secondary"
                >
                  <Check className="h-3.5 w-3.5 text-mint" />
                  {result.approval_status === 'approved' ? 'Approved' : 'Approve'}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="btn-secondary"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Edit config
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="btn-primary"
                >
                  Continue to export
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-ink-2/12 pt-4">
              {(['all', 'easy', 'medium', 'hard'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium capitalize transition-colors ${
                    levelFilter === lvl
                      ? 'border-cyan/35 bg-cyan/12 text-cyan'
                      : 'border-ink-2/14 text-ink-2 hover:text-ink'
                  }`}
                >
                  {lvl}
                </button>
              ))}
              <select
                className="amypo-select ml-auto w-auto py-1.5 text-[12px]"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by question type"
              >
                <option value="all">All types</option>
                {result.question_types.map((qt) => (
                  <option key={qt} value={qt}>
                    {qt}
                  </option>
                ))}
              </select>
            </div>
          </GlassCard>

          <div className="space-y-3">
            {filteredQuestions.map((q, idx) => {
              const qNum = q.number ?? (q.position !== undefined ? q.position + 1 : idx + 1)
              return (
                <AssessmentQuestionCard
                  key={q.id ?? qNum}
                  question={{ ...q, number: qNum }}
                  open={expanded.has(qNum)}
                  onToggle={() => toggleExpand(qNum)}
                />
              )
            })}
          </div>
        </div>
      )}

      {/* Step 3: Export */}
      {step === 3 && result && (
        <GlassCard className="mx-auto max-w-4xl p-6">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-mint/30 bg-mint/12 text-mint">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-[20px] font-semibold text-ink">
              Assessment ready for export
            </h2>
            <p className="mt-1.5 max-w-md text-[13px] text-ink-2">
              {result.total_questions} questions across {result.question_types.length} format(s) for <strong className="text-ink">{result.domain} — {result.topic}</strong>.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={exportJson} className="btn-primary">
                <Download className="h-4 w-4" />
                Download JSON
              </button>
              <button type="button" onClick={exportCsv} className="btn-secondary">
                <Download className="h-4 w-4" />
                Download CSV
              </button>
              <button type="button" onClick={() => setStep(2)} className="btn-ghost">
                Back to preview
              </button>
            </div>
          </div>

          <div className="mt-7 overflow-hidden rounded-xl border border-ink-2/14">
            <div className="border-b border-ink-2/14 bg-recessed/50 px-4 py-2.5 text-[12px] font-medium text-ink-2">
              Preview (
              {(result.questions ?? []).length > 10
                ? `first 10 of ${(result.questions ?? []).length}`
                : `all ${(result.questions ?? []).length}`}{' '}
              rows)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="border-b border-ink-2/12 bg-recessed/30 text-[11px] uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Question</th>
                    <th className="px-4 py-2.5 text-right">Difficulty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-2/10">
                  {(result.questions ?? []).slice(0, 10).map((q, idx) => {
                    const qNum = q.number ?? (q.position !== undefined ? q.position + 1 : idx + 1)
                    const b = diffBucket(q.difficulty)
                    return (
                      <tr key={q.id ?? qNum} className="hover:bg-sheen/[0.02]">
                        <td className="px-4 py-2.5 font-mono text-ink-muted">{qNum}</td>
                        <td className="px-4 py-2.5">
                          <StatusPill tone="neutral">{q.question_type}</StatusPill>
                        </td>
                        <td className="max-w-lg px-4 py-2.5 text-ink">{q.question}</td>
                        <td className="px-4 py-2.5 text-right">
                          <StatusPill
                            tone={b === 'easy' ? 'mint' : b === 'medium' ? 'amber' : 'rose'}
                          >
                            {q.difficulty.toFixed(2)}
                          </StatusPill>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </GlassCard>
      )}
    </div>
  )
}

function AssessmentQuestionCard({
  question,
  open,
  onToggle,
}: {
  question: AssessmentQuestion
  open: boolean
  onToggle: () => void
}) {
  const bucket = diffBucket(question.difficulty)
  const tone = bucket === 'easy' ? 'mint' : bucket === 'medium' ? 'amber' : 'rose'
  const mcqOptions = parseMcqOptions(question.options)
  const copyLines = [question.question]
  if (mcqOptions.length > 0) copyLines.push(mcqOptions.join('\n'))
  copyLines.push('', 'Answer:', String(question.answer_key))

  return (
    <article className="glass-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-6 min-w-[26px] items-center justify-center rounded-md border border-ink-2/18 bg-recessed/60 px-1.5 font-mono text-[11px] font-semibold text-ink-2">
            Q{question.number}
          </span>
          <StatusPill tone="violet">{question.question_type}</StatusPill>
          <StatusPill tone={tone}>
            {bucket} · {question.difficulty.toFixed(2)}
          </StatusPill>
        </div>
        <CopyButton text={copyLines.join('\n')} label="Copy" />
      </div>

      <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-ink">
        {question.question}
      </p>

      {mcqOptions.length > 0 && (
        <ul
          aria-label={`Options for question ${question.number}`}
          className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"
        >
          {mcqOptions.map((opt, i) => {
            const isCorrect =
              open &&
              opt.trim().toUpperCase().startsWith(`${String(question.answer_key).trim().toUpperCase()}.`)
            return (
              <li
                key={i}
                className={`rounded-lg border px-3 py-2 text-[12.5px] transition-colors ${
                  isCorrect
                    ? 'border-mint/40 bg-mint/10 text-ink'
                    : 'border-ink-2/14 bg-recessed/50 text-ink-mid'
                }`}
              >
                {opt}
              </li>
            )
          })}
        </ul>
      )}

      <div className="mt-3.5 border-t border-ink-2/12 pt-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-cyan hover:text-cyan-bright"
        >
          {open ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" /> Hide answer key
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" /> Show answer key
            </>
          )}
        </button>

        {open && (
          <div className="mt-2.5 space-y-2 rounded-xl border border-ink-2/14 bg-recessed/70 p-3.5">
            <p className="whitespace-pre-wrap text-[13px] font-medium leading-relaxed text-ink">
              {String(question.answer_key)}
            </p>
            {question.explanation && (
              <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-mid">
                {String(question.explanation)}
              </p>
            )}
            {question.acceptable_answers && (
              <p className="text-[12px] text-ink-2">
                <span className="font-semibold text-ink">Acceptable answers: </span>
                {Array.isArray(question.acceptable_answers)
                  ? question.acceptable_answers.join('; ')
                  : String(question.acceptable_answers)}
              </p>
            )}
            {question.rubric && (
              <p className="text-[12px] text-ink-2">
                <span className="font-semibold text-ink">Rubric: </span>
                {typeof question.rubric === 'string'
                  ? question.rubric
                  : JSON.stringify(question.rubric)}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  )
}
