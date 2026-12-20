import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  RefreshCw,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react'
import { fetchReviews, updateReview, useApi } from '../api'
import type { ReviewItem } from '../api'
import {
  DomainBadge,
  EmptyState,
  ErrorState,
  GlassCard,
  Modal,
  PageHeader,
  ScoreBar,
  Skeleton,
  Spinner,
  StatusPill,
  formatRelativeTime,
  formatReviewReason,
} from '../components/ui'
import { useToast } from '../components/Toast'

function useMediaQuery(query: string, fallback = true): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return fallback
    }
    return window.matchMedia(query).matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const mq = window.matchMedia(query)
    setMatches(mq.matches)
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches)
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    const legacyMq = mq as MediaQueryList & {
      addListener?: (cb: (e: MediaQueryListEvent) => void) => void
      removeListener?: (cb: (e: MediaQueryListEvent) => void) => void
    }
    legacyMq.addListener?.(onChange)
    return () => legacyMq.removeListener?.(onChange)
  }, [query])

  return matches
}

function reviewTone(status: ReviewItem['status']): 'mint' | 'rose' | 'amber' {
  if (status === 'approved') return 'mint'
  if (status === 'rejected') return 'rose'
  return 'amber'
}

export function ReviewQueue({ onStatusChange }: { onStatusChange?: () => void }) {
  const toast = useToast()
  const { data, loading, error, reload } = useApi(fetchReviews)
  const reviews = data?.reviews ?? []

  const isTabletUp = useMediaQuery('(min-width: 768px)', true)
  const isDesktop = useMediaQuery('(min-width: 1280px)', true)

  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 25

  const counts = useMemo(
    () => ({
      all: reviews.length,
      pending: reviews.filter((r) => r.status === 'pending').length,
      approved: reviews.filter((r) => r.status === 'approved').length,
      rejected: reviews.filter((r) => r.status === 'rejected').length,
    }),
    [reviews],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return reviews.filter((item) => {
      if (filterStatus !== 'all' && item.status !== filterStatus) return false
      if (
        q &&
        !item.question.toLowerCase().includes(q) &&
        !(item.domain ?? '').toLowerCase().includes(q) &&
        !item.reason.toLowerCase().includes(q) &&
        !formatReviewReason(item.reason).toLowerCase().includes(q) &&
        !item.id.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [reviews, filterStatus, query])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  )

  const selectedItem = reviews.find((r) => r.id === selectedId) ?? null

  const handleDecision = async (
    id: string,
    status: 'pending' | 'approved' | 'rejected',
  ) => {
    setUpdatingId(id)
    try {
      await updateReview(id, status)
      toast.success(
        status === 'approved'
          ? 'Review approved'
          : status === 'rejected'
            ? 'Review rejected'
            : 'Returned to pending',
        `Item #${id.slice(0, 8)} updated.`,
      )
      reload()
      onStatusChange?.()
    } catch (err) {
      toast.error(
        'Update failed',
        err instanceof Error ? err.message : 'Unable to update review item.',
      )
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="page-enter space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Quality & Integrity"
        title="Review Queue"
        description="Inspect low-confidence or flagged variations persisted by the generation pipeline and record approve/reject decisions via PATCH /api/v1/reviews/{id}."
        actions={
          <button
            type="button"
            onClick={reload}
            className="btn-secondary min-h-[42px] sm:min-h-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {error && <ErrorState message={error} onRetry={reload} />}

      {/* Filter & search bar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter reviews by status"
        >
          {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => {
            const active = filterStatus === status
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFilterStatus(status)
                  setPage(1)
                }}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium capitalize transition-colors sm:min-h-0 ${
                  active
                    ? 'border-cyan/35 bg-cyan/12 text-ink'
                    : 'border-ink-2/14 bg-panel/40 text-ink-2 hover:border-ink-2/28 hover:text-ink'
                }`}
              >
                {status}
                <span className="font-mono text-[11px] tabular-nums opacity-75">
                  {counts[status]}
                </span>
              </button>
            )
          })}
        </div>

        <div className="relative w-full md:w-80">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search reviews by question, domain, reason, or ID"
            className="amypo-input min-h-[42px] py-1.5 pl-9 text-[12.5px] sm:min-h-0"
            placeholder="Search question, domain, reason, ID…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <GlassCard
          className={`overflow-hidden ${selectedItem && isDesktop ? 'xl:col-span-7' : 'xl:col-span-12'}`}
        >
          {loading ? (
            <div className="space-y-3 p-4 sm:p-5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 w-full md:h-16" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-5 w-5" />}
              title="No review items match"
              description={
                reviews.length === 0
                  ? 'No low-confidence or flagged variations are currently stored in the backend review queue.'
                  : 'Adjust your status filter or search query to view matching items.'
              }
            />
          ) : !isTabletUp ? (
            /* Mobile card list */
            <div className="divide-y divide-ink-2/12" role="list" aria-label="Review queue items">
              {pagedItems.map((item) => {
                const isSelected = selectedItem?.id === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(item.id)}
                    className={`flex w-full flex-col gap-2.5 px-4 py-4 text-left transition-colors ${
                      isSelected
                        ? 'bg-cyan/10 ring-1 ring-inset ring-cyan/30'
                        : 'hover:bg-sheen/[0.03] active:bg-sheen/[0.05]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <DomainBadge domain={item.domain} />
                        <StatusPill tone={reviewTone(item.status)} dot>
                          {item.status}
                        </StatusPill>
                      </div>
                      <span className="font-mono text-[12px] font-semibold tabular-nums text-ink">
                        {(item.confidence_score * 100).toFixed(0)}%
                      </span>
                    </div>

                    <p className="line-clamp-3 text-[13.5px] font-medium leading-snug text-ink">
                      {item.question}
                    </p>

                    <p className="line-clamp-2 text-[12px] leading-relaxed text-ink-2">
                      {formatReviewReason(item.reason)}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                      <span>
                        {item.question_type ?? 'quantitative'} ·{' '}
                        {formatRelativeTime(item.created_at)}
                      </span>
                      <span className="font-mono">#{item.id.slice(0, 8)}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          ) : (
            /* Tablet & desktop table */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="border-b border-ink-2/14 bg-recessed/55 text-[11px] uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Domain</th>
                    <th className="px-4 py-3">Question</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3 text-right">Confidence</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-2/10">
                  {pagedItems.map((item) => {
                    const isSelected = selectedItem?.id === item.id
                    return (
                      <tr
                        key={item.id}
                        tabIndex={0}
                        aria-selected={isSelected}
                        onClick={() => setSelectedId(item.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setSelectedId(item.id)
                          }
                        }}
                        className={`cursor-pointer transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan ${
                          isSelected
                            ? 'bg-cyan/10'
                            : 'hover:bg-sheen/[0.03]'
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top">
                          <DomainBadge domain={item.domain} />
                        </td>
                        <td className="max-w-sm px-4 py-3.5 align-top">
                          <p className="line-clamp-2 font-medium leading-snug text-ink">
                            {item.question}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                            <span>{item.question_type ?? 'quantitative'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(item.created_at)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">#{item.id.slice(0, 8)}</span>
                          </p>
                        </td>
                        <td className="max-w-[220px] px-4 py-3.5 align-top text-ink-2">
                          <span className="line-clamp-2 leading-relaxed">
                            {formatReviewReason(item.reason)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right align-top font-mono font-medium tabular-nums text-ink">
                          {(item.confidence_score * 100).toFixed(0)}%
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <StatusPill tone={reviewTone(item.status)} dot>
                            {item.status}
                          </StatusPill>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!loading && filtered.length > PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-2/14 px-4 py-3 text-[12px] text-ink-2">
              <span className="tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  aria-label="Previous page"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary min-h-[38px] px-2.5 py-1 text-[12px] sm:min-h-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <span className="font-mono text-[11.5px] tabular-nums text-ink">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  aria-label="Next page"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="btn-secondary min-h-[38px] px-2.5 py-1 text-[12px] sm:min-h-0"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </GlassCard>

        {/* Desktop sticky inline inspector */}
        {isDesktop && selectedItem && (
          <GlassCard className="p-5 xl:col-span-5 xl:sticky xl:top-[calc(var(--topbar-h)+1.5rem)] xl:max-h-[calc(100vh-var(--topbar-h)-3rem)] xl:overflow-y-auto">
            <ReviewDetail
              item={selectedItem}
              updating={updatingId === selectedItem.id}
              onClose={() => setSelectedId(null)}
              onDecision={(s) => handleDecision(selectedItem.id, s)}
            />
          </GlassCard>
        )}
      </div>

      {/* Mobile / tablet modal inspector */}
      {!isDesktop && (
        <Modal
          open={Boolean(selectedItem)}
          onClose={() => setSelectedId(null)}
          title={selectedItem ? `Review #${selectedItem.id.slice(0, 8)}` : 'Review Item'}
          subtitle={selectedItem?.domain ?? undefined}
        >
          {selectedItem && (
            <ReviewDetail
              item={selectedItem}
              updating={updatingId === selectedItem.id}
              onDecision={(s) => handleDecision(selectedItem.id, s)}
            />
          )}
        </Modal>
      )}
    </div>
  )
}

function ReviewDetail({
  item,
  updating,
  onClose,
  onDecision,
}: {
  item: ReviewItem
  updating: boolean
  onClose?: () => void
  onDecision: (status: 'pending' | 'approved' | 'rejected') => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-ink-2/14 pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <DomainBadge domain={item.domain} />
            <StatusPill tone="neutral">{item.question_type ?? 'quantitative'}</StatusPill>
            <StatusPill tone={reviewTone(item.status)}>{item.status}</StatusPill>
          </div>
          <p className="mt-1.5 break-all font-mono text-[11px] text-ink-muted">ID: {item.id}</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost shrink-0 px-2.5 py-1 text-[12px]"
          >
            Close
          </button>
        )}
      </div>

      <div>
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Question
        </h3>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink">
          {item.question}
        </p>
      </div>

      <div className="rounded-xl border border-ink-2/14 bg-recessed/65 p-3.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Answer Key
        </h3>
        <p className="mt-1.5 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-soft">
          {item.answer_key}
        </p>
      </div>

      <div className="rounded-xl border border-amber/25 bg-amber/8 p-3 text-[12.5px] leading-relaxed text-amber-tint">
        <span className="font-semibold text-amber">Flagged reason: </span>
        {formatReviewReason(item.reason)}
      </div>

      <div className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Validation Scores
        </h3>
        <ScoreBar label="Difficulty" value={item.scores.difficulty} tone="cyan" />
        <ScoreBar label="Objective" value={item.scores.objective} tone="mint" />
        <ScoreBar label="Bloom" value={item.scores.bloom} tone="violet" />
        <ScoreBar label="Duplicate" value={item.scores.duplicate} tone="amber" />
        <ScoreBar label="Confidence" value={item.confidence_score} tone="cyan" />
      </div>

      <div className="flex flex-wrap gap-2 border-t border-ink-2/14 pt-4">
        <button
          type="button"
          disabled={updating || item.status === 'approved'}
          onClick={() => onDecision('approved')}
          className="btn-success min-h-[44px] flex-1 basis-[120px] sm:min-h-0"
        >
          {updating ? <Spinner className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-4 w-4" />}
          Approve
        </button>
        <button
          type="button"
          disabled={updating || item.status === 'rejected'}
          onClick={() => onDecision('rejected')}
          className="btn-danger min-h-[44px] flex-1 basis-[120px] sm:min-h-0"
        >
          {updating ? <Spinner className="h-3.5 w-3.5" /> : <XCircle className="h-4 w-4" />}
          Reject
        </button>
        {item.status !== 'pending' && (
          <button
            type="button"
            disabled={updating}
            onClick={() => onDecision('pending')}
            className="btn-secondary min-h-[44px] sm:min-h-0"
            title="Return to pending"
            aria-label="Return to pending"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}
