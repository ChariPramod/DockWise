import { describeApiBase, isApiError } from './client';

export interface ErrorDescription {
  title: string;
  message: string;
  hint?: string;
}

export interface OutageDescription {
  title: string;
  message: string;
  /** For whoever runs the API: what to do, and the command for it. */
  help: string;
  command?: string;
}

/** Words for the one panel of a page that has no figures at all. */
export function describeOutage(error: unknown): OutageDescription {
  const quiet = 'No figures are shown until it answers.';
  if (!isApiError(error)) return { title: 'Something went wrong', message: 'No figures are shown.', help: describeError(error).message };
  switch (error.kind) {
    case 'network':
      return {
        title: 'Cannot reach the DockWise API',
        message: quiet,
        help: `No response from ${describeApiBase()}. Start the API with this command, or set VITE_API_BASE to where it runs.`,
        command: 'uv run dockwise serve api',
      };
    case 'timeout':
      return { title: 'The API took too long to answer', message: 'Try again in a moment.', help: `The API is expected at ${describeApiBase()}.` };
    case 'no_snapshot':
      return {
        title: 'No data snapshot is published',
        message: 'The API is running but has no data to serve yet, so no figures are shown.',
        help: 'Publish a snapshot with this command.',
        command: 'uv run dockwise serve publish',
      };
    case 'bad_response':
      return {
        title: 'Unexpected answer from the API',
        message: 'No figures are shown.',
        help: `Check that VITE_API_BASE (${describeApiBase()}) points at the DockWise API.`,
      };
    default:
      return { title: error.status ? `The API failed (HTTP ${error.status})` : 'The API failed', message: quiet, help: error.message };
  }
}

/** Words for an error, by kind. Never phrased so that a failure could read as "all clear". */
export function describeError(error: unknown): ErrorDescription {
  if (!isApiError(error)) {
    const message = error instanceof Error ? error.message : String(error);
    return { title: 'Something went wrong', message: message || 'An unexpected error occurred.' };
  }
  switch (error.kind) {
    case 'network':
      return {
        title: 'Cannot reach the DockWise API',
        message: `No response from ${describeApiBase()}. No figures are shown until it answers.`,
        hint: 'Start it with `uv run dockwise serve api`, or set VITE_API_BASE to where it runs.',
      };
    case 'timeout':
      return {
        title: 'The API took too long to answer',
        message: error.message,
        hint: 'Try again in a moment.',
      };
    case 'no_snapshot':
      return {
        title: 'No data snapshot is published',
        // Not the API's detail: for some endpoints it is a server file path.
        message: 'The API is running but has no data to serve yet, so no figures are shown.',
        hint: 'Publish one with `uv run dockwise serve publish`, then try again.',
      };
    case 'not_found':
      return {
        title: 'No matching port',
        message: error.detail ?? 'No port matches that name.',
      };
    case 'bad_request':
      return {
        title: 'The API rejected this request',
        message: error.detail ?? error.message,
      };
    case 'bad_response':
      return {
        title: 'Unexpected answer from the API',
        message: error.message,
        hint: `Check that VITE_API_BASE (${describeApiBase()}) points at the DockWise API.`,
      };
    case 'http':
    default:
      return {
        title: error.status ? `The API failed (HTTP ${error.status})` : 'The API failed',
        message: error.message,
      };
  }
}
