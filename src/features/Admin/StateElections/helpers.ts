/** Shared formatting + error helpers for the state-admin election screens. */

export function getErrorMessage(error: unknown): string {
  const response = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data;
  const first = response?.errors ? Object.values(response.errors)[0]?.[0] : undefined;
  return first || response?.message || 'The request could not be completed. Please try again.';
}

/** Render a stored UTC datetime string in the viewer's local timezone. */
export function formatDateTime(value: string | null): string {
  if (!value) return 'Not set';
  const iso = value.replace(' ', 'T');
  const hasTz = /(?:Z|[+-]\d{2}:\d{2})$/i.test(iso);
  const date = new Date(hasTz ? iso : `${iso}Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/** Convert a local datetime-local input value into the UTC `Y-m-d H:i:s` the API stores. */
export function toUtcDateTime(value: string): string {
  return new Date(value).toISOString().slice(0, 19).replace('T', ' ');
}

/** Convert a stored UTC datetime string into a `datetime-local` input value. */
export function toLocalInput(value: string | null): string {
  if (!value) return '';
  const iso = value.replace(' ', 'T');
  const hasTz = /(?:Z|[+-]\d{2}:\d{2})$/i.test(iso);
  const date = new Date(hasTz ? iso : `${iso}Z`);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
