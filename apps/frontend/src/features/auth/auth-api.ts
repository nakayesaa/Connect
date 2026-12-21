export type User = { id: string; name: string; email: string; role: 'USER' | 'ADMIN' };

export type LoginChallenge = { challengeId: string; expiresIn: number };

// Sends an authentication request to NestJS with same-origin session cookies.
async function request<T>(path: string, body?: object): Promise<T> {
  const response = await fetch('/api/auth/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(Array.isArray(error.message) ? error.message.join('. ') : error.message || 'Unable to connect to account services.');
  }
  return response.status === 204 ? undefined as T : response.json();
}

let sessionRequest: Promise<User | null> | undefined;

export const authApi = {
  // Starts the backend OTP login challenge using email and password.
  login: (email: string, password: string) => request<LoginChallenge>('login', { email, password }),
  // Creates a new backend account and requests its verification code.
  register: (name: string, email: string, password: string) => request<LoginChallenge>('register', { name, email, password }),
  // Submits the challenge ID and OTP to establish a browser session.
  verify: (challengeId: string, code: string) => request<User>('verify', { challengeId, code }),
  // Calls the backend endpoint that revokes the current session.
  logout: () => request<void>('logout', {}),
  // Loads the current user and attempts a token refresh if authentication expired.
  session() {
    sessionRequest ??= request<User>('me')
      .catch(() => request<User>('refresh', {}))
      .catch(() => null)
      .finally(() => { sessionRequest = undefined; });
    return sessionRequest;
  },
};
