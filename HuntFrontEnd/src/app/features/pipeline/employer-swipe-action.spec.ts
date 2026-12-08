import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { CandidateCard } from '../../core/models';
import { CandidatesService } from '../../core/services/candidates.service';
import { ToastService } from '../../core/services/toast.service';
import { EmployerSwipeAction } from './employer-swipe-action';

function makeCard(overrides: Partial<CandidateCard> = {}): CandidateCard {
  return {
    candidateId: 'cand_a3f',
    anonymousLabel: 'Candidate #A3F',
    stage: 'RightSwiped',
    employerInterested: false,
    compatibilityScore: 0.92,
    matchedSkills: ['Flutter', 'Dart', 'Riverpod'],
    missingSkills: ['REST API'],
    experienceLevel: 'Senior',
    workStyle: 'Remote',
    expectedSalary: 125000,
    headline: 'Mobile engineer',
    swipedAt: '2026-12-01T12:00:00Z',
    application: null,
    ...overrides,
  };
}

describe('EmployerSwipeAction', () => {
  let fixture: ComponentFixture<EmployerSwipeAction>;
  let response: Subject<CandidateCard>;
  let swipe: ReturnType<typeof vi.fn>;
  let toastSuccess: ReturnType<typeof vi.fn>;
  let toastError: ReturnType<typeof vi.fn>;
  let emitted: CandidateCard[];

  const button = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="interested-button"]',
    ) as HTMLButtonElement;

  async function setup(card: CandidateCard): Promise<void> {
    response = new Subject<CandidateCard>();
    swipe = vi.fn(() => response.asObservable());
    toastSuccess = vi.fn();
    toastError = vi.fn();
    emitted = [];

    await TestBed.configureTestingModule({
      imports: [EmployerSwipeAction],
      providers: [
        { provide: CandidatesService, useValue: { swipe } },
        { provide: ToastService, useValue: { success: toastSuccess, error: toastError } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EmployerSwipeAction);
    fixture.componentRef.setInput('jobId', 'job_1');
    fixture.componentRef.setInput('candidate', card);
    fixture.componentInstance.changed.subscribe((c) => emitted.push(c));
    await fixture.whenStable();
  }

  it('calls the swipe API with Right, shows a pending state, then "Interested ✓" and a toast', async () => {
    await setup(makeCard());
    expect(button().textContent?.trim()).toBe('Interested');
    expect(button().getAttribute('aria-pressed')).toBe('false');

    button().click();
    await fixture.whenStable();

    expect(swipe).toHaveBeenCalledTimes(1);
    expect(swipe).toHaveBeenCalledWith('job_1', 'cand_a3f', 'Right');
    // Pending feedback while the request is in flight.
    expect(button().disabled).toBe(true);
    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(button().textContent).toContain('Saving');

    const updated = makeCard({ employerInterested: true, stage: 'Matched' });
    response.next(updated);
    response.complete();
    await fixture.whenStable();

    expect(button().disabled).toBe(false);
    expect(button().textContent?.trim()).toBe('Interested ✓');
    expect(button().classList).toContain('btn-primary');
    expect(button().getAttribute('aria-pressed')).toBe('true');
    expect(toastSuccess).toHaveBeenCalledWith('Marked Candidate #A3F as interested');
    expect(emitted).toEqual([updated]);
  });

  it('withdraws interest with a Left swipe when already interested', async () => {
    await setup(makeCard({ employerInterested: true, stage: 'Matched' }));
    expect(button().textContent?.trim()).toBe('Interested ✓');

    button().click();
    await fixture.whenStable();
    expect(swipe).toHaveBeenCalledWith('job_1', 'cand_a3f', 'Left');

    response.next(makeCard({ employerInterested: false, stage: 'RightSwiped' }));
    response.complete();
    await fixture.whenStable();

    expect(button().textContent?.trim()).toBe('Interested');
    expect(toastSuccess).toHaveBeenCalledWith('Withdrew interest in Candidate #A3F');
  });

  it('reverts the button and shows an error toast when the API fails', async () => {
    await setup(makeCard());

    button().click();
    await fixture.whenStable();
    response.error(
      new HttpErrorResponse({ status: 404, error: { status: 404, title: 'Candidate not found' } }),
    );
    await fixture.whenStable();

    expect(button().disabled).toBe(false);
    expect(button().textContent?.trim()).toBe('Interested');
    expect(button().getAttribute('aria-pressed')).toBe('false');
    expect(toastError).toHaveBeenCalledWith('Candidate not found');
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(emitted).toEqual([]);
  });

  it('ignores extra clicks while a request is pending', async () => {
    await setup(makeCard());
    button().click();
    await fixture.whenStable();
    button().click();
    expect(swipe).toHaveBeenCalledTimes(1);
  });
});
