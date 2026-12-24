import { authClient } from "./auth-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function requireApiUrl() {
  if (!API_URL) {
    throw new ApiError(500, "CONFIG_ERROR", "NEXT_PUBLIC_API_URL is not set.");
  }
  return API_URL;
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const error = body?.error as
      | { code?: string; message?: string }
      | undefined;
    throw new ApiError(
      response.status,
      error?.code ?? "REQUEST_FAILED",
      error?.message ?? "Request failed.",
    );
  }

  return body as T;
}

async function getToken() {
  const { data, error } = await authClient.token();
  if (error || !data?.token) {
    throw new ApiError(401, "UNAUTHORIZED", "You need to sign in again.");
  }
  return data.token;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const baseUrl = requireApiUrl();

  async function send(token: string) {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (init.body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(`${baseUrl}${path}`, { ...init, headers });
  }

  let response = await send(await getToken());
  if (response.status === 401) {
    response = await send(await getToken());
  }

  return parseResponse<T>(response);
}

export async function publicApiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const baseUrl = requireApiUrl();
  const response = await fetch(`${baseUrl}${path}`, init);
  return parseResponse<T>(response);
}
