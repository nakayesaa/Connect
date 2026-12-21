import { authApi } from '../auth/auth-api';

export const categories = {
  SPORTS: 'Sports',
  WORKSHOPS: 'Workshops',
  TRIPS: 'Trips',
  CAMPUS: 'Campus',
  GROUP_PURCHASE: 'Group purchases',
  OTHER: 'Other',
} as const;

export type Category = keyof typeof categories;
export type PlanStatus = 'DRAFT' | 'OPEN_INTEREST' | 'PAYMENT_OPEN' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED';

export type PlanInput = {
  title: string;
  description: string;
  category: Category;
  location: string;
  startsAt: string;
  participantTarget: number;
  priceRupiah: number;
  interestDeadline: string;
  paymentDeadline: string;
};

export type Plan = PlanInput & {
  id: string;
  organizerId: string;
  organizer: { id: string; name: string };
  status: PlanStatus;
  interestedCount: number;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Commitment = { joined: boolean; interestedCount: number; participantTarget: number; status: PlanStatus };
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUND_REQUIRED' | 'REFUND_PENDING' | 'REFUNDED' | 'REVIEW_REQUIRED';
export type Payment = { orderId: string; amountRupiah: number; status: PaymentStatus; paidAt: string | null; createdAt: string };
export type PaymentSummary = { status: PlanStatus; paidCount: number; participantTarget: number };
export type PaymentHistory = PaymentSummary & { payments: Payment[] };
export type Checkout = Payment & { token: string; redirectUrl: string; expiresAt: string };
export const paymentStatuses: Record<PaymentStatus, string> = {
  PENDING: 'Awaiting payment', PAID: 'Paid', FAILED: 'Payment failed', EXPIRED: 'Payment expired',
  REFUND_REQUIRED: 'Refund pending', REFUND_PENDING: 'Refund in progress', REFUNDED: 'Refunded', REVIEW_REQUIRED: 'Under review',
};

export type Participants = {
  items: { createdAt: string; user: { id: string; name: string }; payments: { id: string; status: PaymentStatus; amountRupiah: number; paidAt: string | null }[] }[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type PlanList = { items: Plan[]; total: number; page: number; limit: number; totalPages: number };

// Sends a plan API request and retries protected calls after session refresh.
async function request<T>(path: string, options: RequestInit = {}, protectedRoute = false): Promise<T> {
  const url = '/api/plans' + path;
  // Performs the fetch using the browser authentication cookies.
  const fetchPlan = () => fetch(url, { ...options, credentials: 'same-origin' });
  let response = await fetchPlan();
  if (response.status === 401 && protectedRoute && await authApi.session()) response = await fetchPlan();
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(Array.isArray(data.message) ? data.message.join('. ') : data.message || 'Unable to load plans.');
  }
  return response.status === 204 ? undefined as T : response.json();
}

// Builds HTTP options for a JSON request body.
const json = (method: string, data?: object): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json' }, ...(data ? { body: JSON.stringify(data) } : {}),
});

export const planApi = {
  // Fetches public, owned, or joined plans with query filters and pagination.
  list: (params: URLSearchParams, scope: 'public' | 'mine' | 'committed' = 'public') => request<PlanList>((scope === 'public' ? '' : '/' + scope) + '?' + params.toString(), {}, scope !== 'public'),
  // Fetches public payment progress for a plan.
  paymentSummary: (id: string) => request<PaymentSummary>(`/${id}/payments`),
  // Fetches the logged-in participant payment attempts.
  paymentHistory: (id: string) => request<PaymentHistory>(`/${id}/payment`, {}, true),
  // Requests a hosted Midtrans checkout URL from the backend.
  checkout: (id: string) => request<Checkout>(`/${id}/payment/checkout`, { method: 'POST' }, true),
  // Requests verified gateway reconciliation and returns current payment history.
  syncPayment: (id: string) => request<PaymentHistory>(`/${id}/payment/sync`, { method: 'POST' }, true),
  // Fetches whether the current user has joined the plan.
  commitment: (id: string) => request<Commitment>(`/${id}/commitment`, {}, true),
  // Sends a PUT request to create the participant commitment.
  join: (id: string) => request<Commitment>(`/${id}/commitment`, { method: 'PUT' }, true),
  // Sends a DELETE request to withdraw the participant commitment.
  withdraw: (id: string) => request<Commitment>(`/${id}/commitment`, { method: 'DELETE' }, true),
  // Fetches the organizer participant list with page information.
  participants: (id: string, page: number) => request<Participants>(`/${id}/participants?page=${page}`, {}, true),
  // Fetches a public or organizer-only plan detail response.
  detail: (id: string, mine = false) => request<Plan>(`${mine ? '/mine' : ''}/${id}`, {}, mine),
  // Posts new plan details to the backend.
  create: (data: PlanInput) => request<Plan>('', json('POST', data), true),
  // Patches an existing plan with updated form data.
  edit: (id: string, data: PlanInput) => request<Plan>('/' + id, json('PATCH', data), true),
  // Requests publication of a draft plan.
  publish: (id: string) => request<Plan>(`/${id}/publish`, json('POST'), true),
  // Requests cancellation of a published plan.
  cancel: (id: string) => request<Plan>(`/${id}/cancel`, json('POST'), true),
  // Deletes a draft plan through the backend.
  remove: (id: string) => request<void>('/' + id, { method: 'DELETE' }, true),
  // Sends the cover image as multipart form data to the upload endpoint.
  upload: (id: string, file: File) => {
    const body = new FormData();
    body.append('cover', file);
    return request<Plan>(`/${id}/cover`, { method: 'POST', body }, true);
  },
};

export const statuses: Record<PlanStatus, string> = {
  DRAFT: 'Draft', OPEN_INTEREST: 'Open for interest', PAYMENT_OPEN: 'Payment open',
  CONFIRMED: 'Confirmed', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
};

// Formats backend rupiah amounts for the frontend.
export const formatPrice = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
// Formats backend ISO timestamps into readable dates and times.
export const formatDate = (value: string) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
