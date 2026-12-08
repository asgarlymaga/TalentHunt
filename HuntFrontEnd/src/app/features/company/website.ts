import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

// A host name with at least one dot, optionally prefixed with http(s)://, no spaces.
const WEBSITE_PATTERN = /^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i;

/** Optional website: empty is fine, otherwise it must look like a domain ("techcorp.io" or "https://techcorp.io"). */
export const websiteValidator: ValidatorFn = (control: AbstractControl<string>): ValidationErrors | null => {
  const value = (control.value ?? '').trim();
  if (!value) return null;
  return WEBSITE_PATTERN.test(value) ? null : { website: true };
};

/** Seekers click this link from the job card, so store it with a scheme. */
export function normalizeWebsite(value: string): string {
  const v = value.trim();
  if (!v) return '';
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}
