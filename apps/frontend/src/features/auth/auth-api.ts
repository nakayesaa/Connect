export type User = { id: string; name: string; email: string; role: 'USER' | 'ADMIN' };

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
  login: (email: string, password: string) => request<User>('login', { email, password }),
  register: (name: string, email: string, password: string) => request<User>('register', { name, email, password }),
  logout: () => request<void>('logout', {}),
  session() {
    sessionRequest ??= request<User>('me')
      .catch(() => request<User>('refresh', {}))
      .catch(() => null)
      .finally(() => { sessionRequest = undefined; });
    return sessionRequest;
  },
};
