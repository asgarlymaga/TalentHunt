import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SkillChipInput } from './skill-chip-input';

describe('SkillChipInput', () => {
  let fixture: ComponentFixture<SkillChipInput>;
  let el: HTMLElement;
  let emitted: string[][];

  function setup(initial: string[]): void {
    fixture = TestBed.createComponent(SkillChipInput);
    emitted = [];
    // Behave like a parent using [(skills)]: feed emitted lists back in.
    fixture.componentInstance.skillsChange.subscribe((next) => {
      emitted.push(next);
      fixture.componentRef.setInput('skills', next);
    });
    fixture.componentRef.setInput('skills', initial);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  const input = () => el.querySelector<HTMLInputElement>('[data-testid="skill-input"]')!;
  const chips = () => Array.from(el.querySelectorAll('[data-testid="skill-chip"] span')).map((c) => c.textContent?.trim());

  function type(value: string): void {
    input().value = value;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function press(key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, cancelable: true });
    input().dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  it('adds a skill with Enter without submitting the surrounding form', () => {
    setup([]);
    type('  Angular ');
    const event = press('Enter');
    expect(event.defaultPrevented).toBe(true);
    expect(chips()).toEqual(['Angular']);
    expect(input().value).toBe('');
  });

  it('adds skills when a comma is typed or pasted', () => {
    setup([]);
    type('TypeScript');
    press(',');
    expect(chips()).toEqual(['TypeScript']);

    type('RxJS, SCSS, Sig');
    expect(chips()).toEqual(['TypeScript', 'RxJS', 'SCSS']);
    expect(input().value).toBe(' Sig');
  });

  it('adds a skill with the Add button, which is disabled while the input is empty', () => {
    setup([]);
    const add = el.querySelector<HTMLButtonElement>('[data-testid="skill-add"]')!;
    expect(add.disabled).toBe(true);
    type('Docker');
    expect(add.disabled).toBe(false);
    add.click();
    fixture.detectChanges();
    expect(chips()).toEqual(['Docker']);
  });

  it('removes a chip with its × button', () => {
    setup(['Flutter', 'Dart', 'Riverpod']);
    const removeButtons = el.querySelectorAll<HTMLButtonElement>('[data-testid="skill-chip-remove"]');
    expect(removeButtons[1].getAttribute('aria-label')).toBe('Remove Dart');
    removeButtons[1].click();
    fixture.detectChanges();
    expect(chips()).toEqual(['Flutter', 'Riverpod']);
  });

  it('ignores duplicates case-insensitively and says why', () => {
    setup(['Angular']);
    type('angular');
    press('Enter');
    expect(chips()).toEqual(['Angular']);
    expect(emitted.length).toBe(0);
    expect(el.querySelector('[data-testid="skill-notice"]')?.textContent).toContain('already in the list');

    type('react, REACT, React');
    expect(chips()).toEqual(['Angular', 'react']);
  });

  it('ignores blank entries', () => {
    setup([]);
    type('   ');
    press('Enter');
    type(', ,');
    expect(chips()).toEqual([]);
    expect(emitted.length).toBe(0);
  });
});
