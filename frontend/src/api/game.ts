/**
 * Typed queries for the game screens. Every query key starts with the game
 * id, so advancing the clock can refresh everything about that game at once.
 */

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { BuildingData, FloorData } from '../lib/office'
import { apiGet, apiPost } from './client'

export type Clock = {
  game: number
  tick: number
  now: string
  date: string
  weekday: string
  time: string
  status: 'PAUSED' | 'RUNNING' | 'ENDED'
  ended_reason: '' | 'INSOLVENT' | 'LICENCE_REVOKED' | 'REMOVED_BY_BOARD'
  speed: number
  next_event: { tick: number; at: string }
  pending_events: number
  reporting_data_through: string
  pause_rules: PauseRules
  stopped_by: Notice | null
  latest_notice: number | null
  role: RoleState
}

/** The player's role (P3.1): the screens it sees, and whether the changeover is over. */
export type RoleState = {
  code: string
  title: string
  screens: string[]
  ready: boolean
  ready_at: string | null
}

export type RoleInfo = {
  code: string
  title: string
  description: string
  screens: string[]
  actions: string[]
}

export function useRoles(id: number) {
  return useQuery({
    queryKey: [id, 'role'],
    queryFn: () => apiGet<{ current: RoleState; roles: RoleInfo[] }>(`${game(id)}/role/`),
  })
}

export type Severity = 'INFO' | 'WARNING' | 'CRITICAL'

export type PauseRules = { severities: Severity[]; deadlines: boolean }

/** One entry in the event feed (P2.2). */
export type Notice = {
  id: number
  tick: number
  at: string
  kind: string
  severity: Severity
  title: string
  detail: string
  drill: Drill | null
  deadline: boolean
  paused: boolean
}

export type FeedPage = { notices: Notice[]; more: boolean }

/** A share estimated from a sample, with its 95% margin of error. */
export type Estimate = { share: number | null; margin: number | null; sample: number }

/** What the bureau can see of its data assets (P2.3). */
export type DataAssets = {
  source: 'month_end' | 'now'
  as_of: string
  coverage: { period: string; active_borrowers: number; covered: number; share: number | null }
  accounts: number
  depth_months: number | null
  freshness_days: number | null
  open_accounts: number
  audit: { accuracy: Estimate; one_person: Estimate }
}

type Tally = { total: number; right: number }

export type ReviewSummary = {
  period: string
  match: Tally & { false_merges: number; false_splits: number; other_wrong: number }
  rejected: { total: number; genuine: number }
  consequences: number
}

export type Chain = {
  at: string
  effect: 'MIXED_REPORT' | 'INCOMPLETE_REPORT'
  enquiry: string
  subscriber: string
  accounts: number
  cause: 'DECISION' | 'AUTOMATIC'
  work_item: number | null
  provider: string
  provider_customer: string
  detail: string
}

/** The monthly Data Quality Review: the truth revealed. */
export type Review = {
  period: string
  drill: string[]
  figures: {
    period: string
    match: Tally & {
      false_merges: number
      false_splits: number
      other_wrong: number
      by: Record<string, Tally>
    }
    triage: Tally & {
      genuine_returned: number
      wrongly_loaded: number
      other_wrong: number
      by: Record<string, Tally>
    }
    rejected: {
      total: number
      genuine: number
      rules: { rule: string; description: string; records: number; genuine: number }[]
    }
    assets: {
      visible: Omit<DataAssets, 'source'>
      truth: {
        accuracy: { accounts: number; right: number; share: number | null }
        identity: {
          customers: number
          false_merges: number
          merge_rate: number | null
          people: number
          false_splits: number
          split_rate: number | null
        }
      }
    }
    lending?: {
      subscriber: string
      lent: number
      fell_behind: number
      behind_rate: number | null
      defaulted: number
      default_rate: number | null
      declined: number
      declined_fell_behind: number
      usual_rate: number | null
    }[]
    reputation?: Reputation
    rules?: {
      cleansing: RuleEffect[]
      relaxed: RuleEffect[]
    }
    matching?: {
      tooling: string
      auto_link: number
      review: number
      methods: Record<
        string,
        {
          links: number
          this_month: number
          wrong_merges: number
          false_splits: number
          wrong_this_month: number
        }
      >
    }
    consequences: {
      mixed_reports: number
      incomplete_reports: number
      from_decisions: number
      automatic: number
      chains: Chain[]
    }
  }
}

/** What one of the bureau's own rules did in a month, measured against the truth. */
export type RuleEffect = {
  code: string
  changes: number
  right: number
  fields: string[]
  description?: string
  active?: boolean
}

export type DrillRow = Record<string, unknown>
export type ReviewDrill = {
  key: string
  kind: 'work_items' | 'records' | 'consequences'
  rows: DrillRow[]
}

export type GameSummary = {
  id: number
  bureau: string
  world: number
  scenario: 'ESTABLISHED' | 'STARTUP' | 'SANDBOX'
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'EXPERT'
  setup_status: 'READY' | 'PREPARING' | 'FAILED'
  setup_message: string
  clock: Clock | null
}

export type World = {
  id: number
  seed: number
  scale: string
  history_end: string
  economy: string
}

/** What a new game may be (P3.13): scenarios, difficulties and economies, each explained. */
export type Catalogue = {
  scenarios: { code: GameSummary['scenario']; name: string; does: string }[]
  difficulties: {
    code: GameSummary['difficulty']
    name: string
    does: string
    parameters: Parameters
  }[]
  economies: { code: string; does: string }[]
  scales: string[]
  startup_capital: string
  max_provider_quality: number
}

export type Parameters = {
  cash_adjustment: string
  cost_factor: string
  supplier_patience_days: number
  work_item_days: number
  overdraft_limit: string
  board_patience: number
  economy: string
  provider_quality: number
  starting_cash: string | null
  scale: string | null
}

export function useCatalogue() {
  return useQuery({ queryKey: ['scenarios'], queryFn: () => apiGet<Catalogue>('/scenarios/') })
}

export type Drill = { screen: string; params: Record<string, string> }

export type Metric = {
  key: string
  label: string
  value: string | number | null
  unit: string
  drill: Drill
}

export type InboxMessage = {
  severity: 'WARNING' | 'ERROR'
  title: string
  detail: string
  drill: Drill
}

export type Briefing = {
  today: string
  yesterday: string
  files_received: { reference: string; provider: string }[]
  records: { received: number; accepted: number; unloadable: number; pending: number }
  work: { waiting: number; resolved_yesterday: number }
  enquiries: { count: number; hits: number }
  inbox: InboxMessage[]
}

export type SubmissionRow = {
  reference: string
  provider: string
  provider_name: string
  period: string
  received_at: string
  due_date: string
  late: boolean
  status: string
  received: number | null
  accepted: number | null
  unloadable: number | null
  duplicates: number | null
  pending: number | null
}

/** A file rejected for its columns: what arrived, and the bureau's suggested mapping. */
export type FileMappingOffer = { received: string[]; suggested: string[]; template: string[] }

export type FeedbackReport = {
  submission: string
  provider: string
  period: string
  files_rejected: number
  records_unloadable: number
  records_with_warnings: number
  rules: { rule: string; description: string; records: number }[]
  rows: {
    file: string
    row: number
    account: string
    customer: string
    problems: { rule: string; field: string; value: string; message: string }[]
  }[]
  more_rows: number
  sent: string[]
}

export type OwnRules = {
  cleansing: {
    code: string
    field: string
    action: string
    find: string
    replace: string
    provider: string
    active: boolean
    created_at: string
  }[]
  validation: { code: string; description: string; setting: 'ERROR' | 'WARNING' }[]
  actions: { code: string; description: string }[]
  providers: string[]
}

export type Reputation = {
  as_of: string
  subscribers: {
    score: number
    hit_rate: number
    accuracy: number
    disputes_on_time: number
    enquiries: number
  }
  providers: { score: number; providers: number }
  regulator: { score: number; findings: number; level: number }
}

export type MarketData = {
  reputation: Reputation
  subscribers: {
    code: string
    name: string
    active: boolean
    since: string
    price: string | null
    renews_on: string | null
    left_on: string | null
    renewals: number
    enquiries_3m: number
    hits_3m: number
    score_uptake: number
    mobile_checks_3m: number
  }[]
}

export function useMarket(id: number) {
  return useQuery({
    queryKey: [id, 'market'],
    queryFn: () => apiGet<MarketData>(`${game(id)}/market/`),
  })
}

export type DisputesData = {
  disputes: {
    number: number
    subject: string
    claim: string
    accounts: string[][]
    received_at: string
    due_date: string
    status: 'OPEN' | 'RESOLVED'
    outcome: string
    resolved_at: string | null
    work_item: number | null
    corrections: number
    overdue: boolean
  }[]
  regulator: {
    level: number
    standing: string
    findings_recent: number
    ladder: { findings: number; level: number; what: string }[]
    history: { at: string; level: number; findings: number; why: string }[]
    findings: { kind: string; reference: string; raised_at: string; detail: string }[]
  }
  statutory_working_days: number
}

export function useDisputes(id: number) {
  return useQuery({
    queryKey: [id, 'disputes'],
    queryFn: () => apiGet<DisputesData>(`${game(id)}/disputes/`),
  })
}

export type ProviderRow = {
  code: string
  name: string
  cooperation: 'cooperative' | 'lukewarm' | 'strained'
  trained_this_month: boolean
  penalties_this_month: number
  recent: {
    reference: string
    period: string
    received_at: string
    days_late: number
    records: number | null
    unloadable: number | null
    feedback_sent: boolean
  }[]
}

export function useProviders(id: number) {
  return useQuery({
    queryKey: [id, 'providers'],
    queryFn: () =>
      apiGet<{ providers: ProviderRow[]; training_cost: string }>(`${game(id)}/providers/`),
  })
}

export function useFeedback(id: number, reference: string) {
  return useQuery({
    queryKey: [id, 'feedback', reference],
    queryFn: () => apiGet<FeedbackReport>(`${game(id)}/submissions/${reference}/feedback/`),
  })
}

export function useOwnRules(id: number) {
  return useQuery({
    queryKey: [id, 'rules'],
    queryFn: () => apiGet<OwnRules>(`${game(id)}/rules/`),
  })
}

export type SubmissionDetail = {
  reference: string
  provider: string
  period: string
  template_version: string
  received_at: string
  due_date: string
  late: boolean
  status: string
  files: {
    name: string
    kind: string
    format: string
    size: number
    sha256: string
    status: string
    rejection_reason: string
    mapped: boolean
    mapping: FileMappingOffer | null
  }[]
  runs: {
    run_number: number
    template_version: string
    started_at: string
    completed_at: string
    status: string
    received: number
    accepted: number
    unloadable: number
    duplicates: number
    pending: number
    reconciles: boolean
    customers_created: number
    accounts_created: number
    issues: { rule_code: string; severity: string; message: string; count: number }[]
    examples: { row: number; file: string; rule: string; field: string; value: string }[]
  }[]
}

export type WorkItemRow = {
  number: number
  type: 'MATCH_REVIEW' | 'UNLOADABLE_TRIAGE' | 'DISPUTE' | 'REGULATORY_RETURN'
  status: 'OPEN' | 'IN_PROGRESS' | 'DONE'
  difficulty: number
  created_tick: number
  assignee: string | null
  decision: string | null
  resolved_by: string | null
  resolved_tick: number | null
}

export type WorkItemDetail = WorkItemRow & {
  provider: { code: string; name: string } | null
  regulatory_return?: {
    period: string
    due_date: string
    filed_at: string | null
    filed_by: string | null
    figures: Record<string, number>
  }
  dispute?: {
    number: number
    subject: string
    claim: string
    received_at: string
    due_date: string
    status: string
    outcome: string
    enquiry: string | null
  } | null
  accounts?: {
    provider: string
    account: string
    opened: string | null
    status: string
    disputed: boolean
  }[]
  on_file: {
    reporting_date: string
    status: string
    balance: string
    arrears: string
    days_past_due: number
    disbursement_date: string | null
  } | null
  record: Record<string, string> | null
  candidate: {
    reference: string
    name: string | null
    date_of_birth: string | null
    registration_date: string | null
  } | null
  score: number | null
  assist?: {
    estimated_accuracy?: { share: number; by: string } | null
    recommendation?: { decision: string; why: string } | null
  }
  evidence: {
    identifier_field?: string
    identifier?: string
    reasons?: string[]
    errors?: { rule: string; field: string; value: string }[]
  }
  proposal: Record<string, string>
  allowed_decisions: string[]
  explanation: string | null
}

export type Employee = {
  number: string
  name: string
  job_title: string
  skills: Record<string, number>
  experience: Record<string, number>
  morale: number
  done_today: number
}

export type CustomerRow = { reference: string; type: string; name: string }

export type CustomerDetail = CustomerRow & {
  date_of_birth: string | null
  gender: string | null
  identifiers: { type: string; value: string }[]
  contacts: { value: string; primary: boolean }[]
  provider_links: { provider: string; number: string }[]
  accounts: {
    lender: string
    account_number: string
    facility_type: string
    facility_type_name: string
    opened: string | null
    original_amount: string
    status: string
    status_name: string
    observations: {
      date: string
      balance: string
      arrears: string
      days_past_due: number
      status: string
      status_name: string
      source: string
    }[]
  }[]
  dishonoured_cheques: {
    lender: string
    account_number: string
    cheque_number: string
    date_issued: string
    date_bounced: string
    reason: string
    currency: string
    amount: string
  }[]
  judgments: {
    plaintiff: string
    court: string
    court_type: string
    case_number: string
    filing_date: string
    case_type: string
    case_reason: string
    currency: string
    amount: string
  }[]
  enquiries: { reference: string; subscriber: string; at: string; purpose: string }[]
}

export type EnquiryRow = {
  reference: string
  subscriber: string
  product: string
  purpose: string
  enquired_at: string
  outcome: 'HIT' | 'NO_HIT'
  customer: string | null
  accounts_reported: number
  score: number | null
  band: string | null
}

export type StatementRow = { code: string; name: string; amount: string }

export type Finance = {
  as_of: string
  trial_balance: {
    rows: { code: string; name: string; debit: string; credit: string }[]
    total_debit: string
    total_credit: string
  }
  income_last_month: IncomeStatement
  income_month_to_date: IncomeStatement
  income_year_to_date: IncomeStatement
  balance_sheet: {
    assets: StatementRow[]
    liabilities: StatementRow[]
    equity: StatementRow[]
    total_assets: string
    total_liabilities: string
    total_equity: string
    balances: boolean
  }
  cash: { bank: string; receivables: string; overdue_invoices: number; taxes_owed: string }
}

export type IncomeStatement = {
  start: string
  end: string
  income: StatementRow[]
  expenses: StatementRow[]
  total_income: string
  total_expenses: string
  net_profit: string
}

export type JournalRow = {
  reference: string
  date: string
  description: string
  source: string
  lines: { account: string; debit: string; credit: string }[]
}

export type InvoiceRow = {
  number: string
  subscriber: string
  period: string
  issued: string
  due: string
  tax: string
  total: string
  outstanding: string
  tax_rules: string
}

function query(params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  return entries.length ? `?${new URLSearchParams(entries as [string, string][])}` : ''
}

const game = (id: number) => `/games/${id}`

export function useGames() {
  return useQuery({ queryKey: ['games'], queryFn: () => apiGet<GameSummary[]>('/games/') })
}

export function useWorlds() {
  return useQuery({ queryKey: ['worlds'], queryFn: () => apiGet<World[]>('/worlds/') })
}

export function useGame(id: number) {
  return useQuery({
    queryKey: [id, 'game'],
    queryFn: () => apiGet<GameSummary>(`${game(id)}/`),
    refetchInterval: (q) => {
      const data = q.state.data
      if (!data) return false
      if (data.setup_status === 'PREPARING') return 3000
      return data.clock?.status === 'RUNNING' ? 2000 : false
    },
  })
}

export function useFeed(id: number, severity: Severity | undefined) {
  return useInfiniteQuery({
    queryKey: [id, 'feed', severity ?? 'all'],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams()
      if (severity) query.set('severity', severity)
      if (pageParam) query.set('before', String(pageParam))
      const rest = query.toString()
      return apiGet<FeedPage>(`${game(id)}/feed/${rest ? `?${rest}` : ''}`)
    },
    initialPageParam: 0,
    getNextPageParam: (last) => (last.more ? last.notices[last.notices.length - 1]?.id : undefined),
  })
}

export function useDataAssets(id: number) {
  return useQuery({
    queryKey: [id, 'data-assets'],
    queryFn: () => apiGet<DataAssets>(`${game(id)}/data-assets/`),
  })
}

export function useReviews(id: number) {
  return useQuery({
    queryKey: [id, 'reviews'],
    queryFn: () => apiGet<ReviewSummary[]>(`${game(id)}/reviews/`),
  })
}

export function useReview(id: number, period: string) {
  return useQuery({
    queryKey: [id, 'review', period],
    queryFn: () => apiGet<Review>(`${game(id)}/reviews/${period}/`),
  })
}

export function useReviewDrill(id: number, period: string, key: string | null) {
  return useQuery({
    queryKey: [id, 'review', period, 'drill', key],
    queryFn: () =>
      apiGet<ReviewDrill>(
        `${game(id)}/reviews/${period}/drill/?key=${encodeURIComponent(key ?? '')}`,
      ),
    enabled: key !== null,
  })
}

export function useDashboard(id: number) {
  return useQuery({
    queryKey: [id, 'dashboard'],
    queryFn: () => apiGet<{ as_of: string; metrics: Metric[] }>(`${game(id)}/dashboard/`),
  })
}

export function useBriefing(id: number) {
  return useQuery({
    queryKey: [id, 'briefing'],
    queryFn: () => apiGet<Briefing>(`${game(id)}/briefing/`),
  })
}

export function useSubmissions(id: number, params: Record<string, string | undefined>) {
  return useQuery({
    queryKey: [id, 'submissions', params],
    queryFn: () => apiGet<SubmissionRow[]>(`${game(id)}/submissions/${query(params)}`),
  })
}

export function useSubmission(id: number, reference: string) {
  return useQuery({
    queryKey: [id, 'submission', reference],
    queryFn: () => apiGet<SubmissionDetail>(`${game(id)}/submissions/${reference}/`),
  })
}

export function useWorkItems(id: number, status: string | undefined) {
  return useQuery({
    queryKey: [id, 'work-items', status],
    queryFn: () => apiGet<WorkItemRow[]>(`${game(id)}/work-items/${query({ status })}`),
  })
}

export function useWorkItem(id: number, number: number) {
  return useQuery({
    queryKey: [id, 'work-item', number],
    queryFn: () => apiGet<WorkItemDetail>(`${game(id)}/work-items/${number}/`),
  })
}

export function useEmployees(id: number) {
  return useQuery({
    queryKey: [id, 'employees'],
    queryFn: () => apiGet<Employee[]>(`${game(id)}/employees/`),
  })
}

export function useCustomers(id: number, q: string) {
  return useQuery({
    queryKey: [id, 'customers', q],
    queryFn: () => apiGet<CustomerRow[]>(`${game(id)}/customers/${query({ q })}`),
  })
}

export function useCustomer(id: number, reference: string) {
  return useQuery({
    queryKey: [id, 'customer', reference],
    queryFn: () => apiGet<CustomerDetail>(`${game(id)}/customers/${reference}/`),
  })
}

export function useEnquiries(id: number, params: Record<string, string | undefined>) {
  return useQuery({
    queryKey: [id, 'enquiries', params],
    queryFn: () => apiGet<EnquiryRow[]>(`${game(id)}/enquiries/${query(params)}`),
  })
}

export function useFinance(id: number) {
  return useQuery({
    queryKey: [id, 'finance'],
    queryFn: () => apiGet<Finance>(`${game(id)}/finance/`),
  })
}

export function useLedger(id: number, params: Record<string, string | undefined>) {
  return useQuery({
    queryKey: [id, 'ledger', params],
    queryFn: () => apiGet<JournalRow[]>(`${game(id)}/ledger/${query(params)}`),
  })
}

export function useInvoices(id: number, unpaid: string | undefined) {
  return useQuery({
    queryKey: [id, 'invoices', unpaid],
    queryFn: () => apiGet<InvoiceRow[]>(`${game(id)}/invoices/${query({ unpaid })}`),
  })
}

export type MatchingPolicy = {
  tooling: string
  auto_link: number
  review: number
  options: { level: string; description: string; monthly_cost: string }[]
}

export function useMatchingPolicy(id: number) {
  return useQuery({
    queryKey: [id, 'matching-policy'],
    queryFn: () => apiGet<MatchingPolicy>(`${game(id)}/matching-policy/`),
  })
}

export type RejectionPolicy = {
  policy: string
  options: { code: string; description: string }[]
}

export function useRejectionPolicy(id: number) {
  return useQuery({
    queryKey: [id, 'rejection-policy'],
    queryFn: () => apiGet<RejectionPolicy>(`${game(id)}/rejection-policy/`),
  })
}

/** A game command (clock, decision). Refreshes everything about the game afterwards. */
export function useGameCommand<T>(id: number, path: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: unknown) => apiPost<T>(`${game(id)}${path}`, body),
    onSuccess: () => client.invalidateQueries({ queryKey: [id] }),
  })
}

/** A command sent from the office's menus (P4.7): to its 2D screen's own endpoint. */
export function useOfficeCommand(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (c: { path: string; body: unknown }) =>
      apiPost<unknown>(`${game(id)}${c.path}`, c.body),
    onSuccess: () => client.invalidateQueries({ queryKey: [id] }),
  })
}

// --- Departments (P2.9) ---------------------------------------------------------------

export type StaffData = {
  team: {
    number: string
    name: string
    job_title: string
    skills: Record<string, number>
    morale: number
    salary: string
    market_salary: string
    hired_on: string
    active: boolean
    away: boolean
  }[]
  candidates: {
    number: number
    name: string
    job_title: string
    skills: Record<string, number>
    asking_salary: string
    hired: boolean
  }[]
  month: string
  training_cost: string
  training_types: string[]
}

export function useStaff(id: number) {
  return useQuery({
    queryKey: [id, 'staff'],
    queryFn: () => apiGet<StaffData>(`${game(id)}/staff/`),
  })
}

export type Terms = {
  term_months: number
  service_level: 'STANDARD' | 'PREMIUM'
  monthly_minimum: string
  discount_threshold: number | null
  discount_rate: string
}

export type Proposal = Terms & {
  number: number
  lender: string
  price: string
  sent_at: string
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'COUNTERED' | 'LAPSED'
  answered_at: string | null
  counter_price: string | null
}

export type LenderResearch = {
  ready_on: string
  findings: { volume: number; priority: string; values: string; type: string } | null
  meeting_on: string | null
  meeting: { price: string; said: string } | null
  met_recently: boolean
}

export type SalesData = {
  reputation: { score: number; hit_rate: number; accuracy: number; enquiries: number }
  list_price: string
  answer_days: number
  research_days: number
  meeting_days: number
  counter_days: number
  subscribers: ({
    code: string
    name: string
    active: boolean
    since: string
    price: string | null
    end_date: string | null
  } & Partial<Terms>)[]
  prospects: {
    code: string
    name: string
    type: string
    waiting: boolean
    research: LenderResearch | null
  }[]
  proposals: Proposal[]
}

export function useSales(id: number) {
  return useQuery({
    queryKey: [id, 'sales'],
    queryFn: () => apiGet<SalesData>(`${game(id)}/sales/`),
  })
}

export type ItData = {
  capacity: 'STANDARD' | 'HIGH'
  levels: { level: 'STANDARD' | 'HIGH'; files_per_night: number; monthly_cost: string }[]
  files_waiting: number
  down: boolean
  vendor_cost: string
  incidents: {
    number: number
    kind: string
    detail: string
    started_tick: number
    ends_tick: number
    hours: number
    response: '' | 'VENDOR' | 'BACKUP'
    active: boolean
  }[]
}

export function useIt(id: number) {
  return useQuery({
    queryKey: [id, 'it'],
    queryFn: () => apiGet<ItData>(`${game(id)}/it/`),
  })
}

// --- Bureau Health and the paths to failure (P2.10) -------------------------------------

export type HealthPart = { score: number | null; rating: 'good' | 'watch' | 'poor' | 'unknown' }

export type FailurePath = {
  key: 'INSOLVENT' | 'LICENCE_REVOKED' | 'REMOVED_BY_BOARD'
  name: string
  steps: { code: string; label: string; reached: boolean }[]
  current: string | null
  next: string | null
  detail: string
  path_back: string
}

export type HealthData = {
  as_of: string
  overall: number
  parts: {
    financial: HealthPart & {
      bank: string
      monthly_costs: string
      runway_months: number
      result_3_months: string
      overdraft_limit: string
      overdraft_used: string
      stage: string
    }
    data_quality: HealthPart & {
      as_of: string | null
      accuracy: number | null
      coverage: number | null
      freshness_days?: number | null
    }
    reputation: HealthPart & { subscribers: number; providers: number; regulator: number }
    compliance: HealthPart & { level: number; standing: string; findings_6_months: number }
    team: HealthPart & {
      staff: number
      average_morale: number | null
      open_items: number
      resignations_3_months: number
    }
  }
  ended: { reason: string; title: string } | null
  failures: FailurePath[]
  board_reviews: { period: string; confidence: number; verdict: string; detail: string }[]
  funding: {
    max: string
    needs_confidence: number
    requests: {
      number: number
      requested_at: string
      amount: string
      granted: boolean
      reason: string
    }[]
  }
}

export function useHealth(id: number) {
  return useQuery({
    queryKey: [id, 'health'],
    queryFn: () => apiGet<HealthData>(`${game(id)}/health/`),
  })
}

// --- Learning: missions, assistance, the Handbook (P2.11) --------------------------------

export type MissionRow = {
  code: string
  title: string
  concept: string
  track: 'CAMPAIGN' | 'WORKSPACE'
  role: string
  handbook: string[]
  status: 'DONE' | 'CURRENT' | 'LATER'
  debrief: {
    headline: string
    figures: [string, string | number][]
    lessons: string[]
  } | null
  objectives?: { text: string; done: boolean; progress: string }[]
  question?: {
    text: string
    ready: boolean
    unit: string
    answered: boolean
    attempts: number
  } | null
}

export type MissionsData = {
  campaign: boolean
  missions: MissionRow[]
  last_answer?: { right: boolean }
}

export function useMissions(id: number) {
  return useQuery({
    queryKey: [id, 'missions'],
    queryFn: () => apiGet<MissionsData>(`${game(id)}/missions/`),
  })
}

export type Assistance = {
  assist_accuracy: boolean
  assist_recommend: boolean
  assist_extended_deadlines: boolean
  pause_all: boolean
}

export function useAssistance(id: number) {
  return useQuery({
    queryKey: [id, 'assistance'],
    queryFn: () => apiGet<Assistance>(`${game(id)}/assistance/`),
  })
}

export type HandbookEntry = {
  key: string
  title: string
  body: string
  in_practice: string
  screen: string
  citations: { instrument: string; provision: string; reference: string; status: string }[]
  regulatory: boolean
  reviewed: boolean
  added: string
}

export function useHandbook(id: number) {
  return useQuery({
    queryKey: ['handbook', id],
    queryFn: () =>
      apiGet<{ disclaimer: string; entries: HandbookEntry[] }>(`${game(id)}/handbook/`),
    staleTime: Infinity,
  })
}

export type AccountRow = {
  provider: string
  account: string
  customer: string
  facility_type: string
  facility_type_name: string
  opened: string | null
  amount: string
  status: string
  status_name: string
}

export function useAccounts(id: number, status: string | undefined) {
  return useQuery({
    queryKey: [id, 'accounts', status],
    queryFn: () => apiGet<AccountRow[]>(`${game(id)}/accounts/${query({ status })}`),
  })
}

// --- The office (P4.1: the building, then the floor in view) ---------------------------

/** The building's floors and rooms: small, and changes only when a Startup rents an office. */
export function useBuilding(id: number) {
  return useQuery({
    queryKey: [id, 'office'],
    queryFn: () => apiGet<BuildingData>(`${game(id)}/office/`),
    refetchInterval: 15000,
  })
}

/** What the floor in view draws; refreshed every two seconds while the page is open. */
export function useOfficeFloor(id: number, floor: string | null) {
  return useQuery({
    queryKey: [id, 'office', floor],
    queryFn: () => apiGet<FloorData>(`${game(id)}/office/${floor}/`),
    enabled: floor !== null,
    refetchInterval: 2000,
  })
}
