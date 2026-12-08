const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

// Token mantido apenas em memória JS (nunca em localStorage ou sessionStorage)
let authTokenInMemory: string | null = null;

export function setAuthToken(token: string | null): void {
  authTokenInMemory = token;
}

export function getAuthToken(): string | null {
  return authTokenInMemory;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, requireAuth = false } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (authTokenInMemory) {
    headers.Authorization = `Bearer ${authTokenInMemory}`;
  } else if (requireAuth) {
    throw new Error('Sessão não autenticada. Faça login para continuar.');
  }

  const url = `${API_BASE}/${path.replace(/^\/+/, '')}`;
  const response = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(
      response.ok
        ? 'Resposta inesperada do servidor PHP.'
        : `API PHP indisponível (${response.status}). Verifique se o servidor PHP/MySQL está ativo e o arquivo database.sql foi importado.`
    );
  }

  if (!response.ok) {
    throw new Error(parsed?.error || `Erro na requisição (${response.status})`);
  }

  return parsed as T;
}

export async function apiUploadFile<T>(path: string, formData: FormData): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (authTokenInMemory) {
    headers.Authorization = `Bearer ${authTokenInMemory}`;
  } else {
    throw new Error('Sessão administrativa necessária para enviar arquivos.');
  }

  const url = `${API_BASE}/${path.replace(/^\/+/, '')}`;
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: formData,
  });

  const text = await response.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Falha ao enviar arquivo (${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(parsed?.error || `Erro no upload (${response.status})`);
  }

  return parsed as T;
}
