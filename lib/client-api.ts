export async function readApiJson<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`The server returned an unexpected response (HTTP ${response.status}). Please refresh and try again.`)
  }

  try {
    return await response.json() as T
  } catch {
    throw new Error(`The server returned invalid data (HTTP ${response.status}). Please refresh and try again.`)
  }
}
