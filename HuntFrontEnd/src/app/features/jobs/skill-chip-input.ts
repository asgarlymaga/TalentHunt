import { Component, input, output, signal } from '@angular/core';

/** Longest single skill we accept; keeps chips readable on the seeker's card. */
export const MAX_SKILL_LENGTH = 40;

/**
 * Chip input for a job's required skills: type a skill and press Enter, type a comma, or press Add;
 * remove a chip with its × button. Duplicates are ignored case-insensitively ("angular" == "Angular").
 * Endpoints: none, the parent form sends the list with POST /api/jobs or PUT /api/jobs/{id}.
 * Decision it simplifies: "Which concrete skills does this role need?" — one chip per skill keeps the
 * list scannable and matches how seekers' skills are compared against the job.
 */
@Component({
  selector: 'app-skill-chip-input',
  template: `
    <div class="chip-box" [class.invalid]="invalid()">
      @if (skills().length) {
        <ul class="chips" aria-label="Added skills" data-testid="skill-chips">
          @for (skill of skills(); track skill; let i = $index) {
            <li class="chip" data-testid="skill-chip">
              <span>{{ skill }}</span>
              <button
                type="button"
                class="remove"
                [attr.aria-label]="'Remove ' + skill"
                data-testid="skill-chip-remove"
                (click)="remove(i)"
              >
                ×
              </button>
            </li>
          }
        </ul>
      }
      <div class="entry">
        <input
          class="input"
          type="text"
          [id]="inputId()"
          [value]="draft()"
          [attr.maxlength]="maxLength"
          [attr.aria-describedby]="describedBy()"
          placeholder="e.g. Angular, then Enter"
          autocomplete="off"
          data-testid="skill-input"
          (input)="onInput($event)"
          (keydown)="onKeydown($event)"
          (blur)="touched.emit()"
        />
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          data-testid="skill-add"
          [disabled]="!draft().trim()"
          (click)="commitDraft()"
        >
          Add
        </button>
      </div>
    </div>
    @if (notice()) {
      <p class="notice" role="status" data-testid="skill-notice">{{ notice() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .chip-box {
      display: grid;
      gap: var(--space-2);
    }
    .chip-box.invalid .input {
      border-color: var(--clay);
    }
    .chips {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .remove {
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      margin-right: -4px;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--muted);
      font: inherit;
      font-size: 1rem;
      line-height: 1;
      cursor: pointer;
      &:hover {
        background: var(--line);
        color: var(--ink);
      }
    }
    .entry {
      display: flex;
      gap: var(--space-2);
      align-items: center;
    }
    .entry .input {
      flex: 1;
      min-width: 0;
    }
    .notice {
      margin: var(--space-1) 0 0;
      font-size: 0.8rem;
      color: var(--muted);
    }
  `,
})
export class SkillChipInput {
  readonly skills = input.required<readonly string[]>();
  readonly inputId = input('skill-input');
  readonly describedBy = input<string | null>(null);
  readonly invalid = input(false);

  /** Emits the full new list; pairs with [skills] so the parent can use [(skills)]. */
  readonly skillsChange = output<string[]>();
  readonly touched = output<void>();

  protected readonly maxLength = MAX_SKILL_LENGTH;
  protected readonly draft = signal('');
  protected readonly notice = signal<string | null>(null);

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    // Mobile keyboards often skip keydown for ",", and pasted text may hold several skills.
    if (value.includes(',')) {
      const parts = value.split(',');
      const rest = parts.pop() ?? '';
      this.addMany(parts);
      this.setDraft(event.target as HTMLInputElement, rest);
      return;
    }
    this.draft.set(value);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      // Enter must not submit the surrounding job form.
      event.preventDefault();
      this.commitDraft();
      this.setDraft(event.target as HTMLInputElement, this.draft());
    }
  }

  /** Adds whatever is typed (Add button, Enter, comma). */
  commitDraft(): void {
    if (!this.draft().trim()) return;
    this.addMany([this.draft()]);
    this.draft.set('');
  }

  remove(index: number): void {
    const next = this.skills().filter((_, i) => i !== index);
    this.notice.set(null);
    this.skillsChange.emit(next);
  }

  private addMany(raw: readonly string[]): void {
    const next = [...this.skills()];
    const seen = new Set(next.map((s) => s.toLowerCase()));
    const duplicates: string[] = [];
    for (const candidate of raw) {
      const skill = candidate.trim().replace(/\s+/g, ' ').slice(0, MAX_SKILL_LENGTH);
      if (!skill) continue;
      const key = skill.toLowerCase();
      if (seen.has(key)) {
        duplicates.push(skill);
        continue;
      }
      seen.add(key);
      next.push(skill);
    }
    this.notice.set(duplicates.length ? `"${duplicates[0]}" is already in the list.` : null);
    if (next.length !== this.skills().length) {
      this.skillsChange.emit(next);
    }
  }

  private setDraft(el: HTMLInputElement, value: string): void {
    this.draft.set(value);
    // Keep the DOM in sync even when the signal value did not change (e.g. '' -> '').
    el.value = value;
  }
}
