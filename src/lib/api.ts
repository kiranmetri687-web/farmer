export async function safeJson<T = any>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    if (!res.ok) {
      throw new Error(`Request failed with status ${res.status}`);
    }
    return {} as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    if (text.trim().startsWith('<') || text.includes('The page could not be found')) {
      throw new Error(
        `API endpoint returned an HTML error (${res.status}) instead of JSON. Please check your Vercel API routes and environment variables.`
      );
    }
    throw new Error(
      res.ok
        ? 'Received an unexpected non-JSON response from the server.'
        : `Server error (${res.status}): ${text.slice(0, 120)}`
    );
  }
}
