import { CandidateCard, CompanyProfile, CurrentUser, JobPosting } from '../models';

/** Demo login that the mock backend always accepts. */
export const DEMO_EMPLOYER = { email: 'recruiter@techcorp.io', password: 'Password123!' } as const;

export interface MockAccount {
  user: CurrentUser;
  password: string;
  company: CompanyProfile;
}

export interface MockDbState {
  accounts: MockAccount[];
  /** Jobs keyed by owning user id. */
  jobs: Record<string, JobPosting[]>;
  /** Candidates keyed by job id. */
  candidates: Record<string, CandidateCard[]>;
}

const STORAGE_KEY = 'hunt-admin.mock-db.v1';

function seed(): MockDbState {
  const userId = 'emp_techcorp';
  const jobs: JobPosting[] = [
    {
      id: 'job_1',
      title: 'Senior Flutter Developer',
      oneLinePitch: 'Build high-volume consumer swiping experiences.',
      requiredSkills: ['Flutter', 'Dart', 'Riverpod', 'REST API'],
      salaryMin: 120000,
      salaryMax: 150000,
      experienceLevel: 'Senior',
      workStyle: 'Remote',
      status: 'Active',
      createdAt: '2026-11-20T09:00:00Z',
      candidateCount: 0,
    },
    {
      id: 'job_2',
      title: 'Full Stack .NET Engineer',
      oneLinePitch: 'Architect async pipelines that power job matching.',
      requiredSkills: ['C#', 'ASP.NET Core', 'PostgreSQL', 'Docker'],
      salaryMin: 110000,
      salaryMax: 140000,
      experienceLevel: 'Mid',
      workStyle: 'Hybrid',
      status: 'Active',
      createdAt: '2026-11-28T14:30:00Z',
      candidateCount: 0,
    },
    {
      id: 'job_3',
      title: 'Frontend Angular Specialist',
      oneLinePitch: 'Design signal-based recruiter dashboards.',
      requiredSkills: ['Angular', 'TypeScript', 'RxJS', 'SCSS'],
      salaryMin: 100000,
      salaryMax: 130000,
      experienceLevel: 'Senior',
      workStyle: 'Remote',
      status: 'Draft',
      createdAt: '2026-12-03T11:15:00Z',
      candidateCount: 0,
    },
  ];

  const candidates: Record<string, CandidateCard[]> = {
    job_1: [
      card('cand_a3f', 'A3F', 'RightSwiped', false, 0.92, ['Flutter', 'Dart', 'Riverpod'], ['REST API'], 'Senior', 'Remote', 125000, 'Mobile engineer, 7 yrs shipping consumer apps', null),
      card('cand_b71', 'B71', 'RightSwiped', false, 0.74, ['Flutter', 'Dart'], ['Riverpod', 'REST API'], 'Mid', 'Remote', 110000, 'Cross-platform developer moving into senior roles', null),
      card('cand_c09', 'C09', 'Matched', true, 0.88, ['Flutter', 'Dart', 'REST API'], ['Riverpod'], 'Senior', 'Hybrid', 135000, 'Led a 4-person Flutter team at a fintech', null),
      card('cand_d42', 'D42', 'Applied', true, 0.95, ['Flutter', 'Dart', 'Riverpod', 'REST API'], [], 'Senior', 'Remote', 140000, 'Built swipe UIs used by 2M users', {
        cvSnapshotUrl: '/mock-cvs/generated-d42.pdf',
        cvSource: 'Generated',
        cvFileName: 'Profile_Generated_CV.pdf',
        sentAt: '2026-12-05T10:12:00Z',
      }),
      card('cand_e18', 'E18', 'Applied', false, 0.81, ['Flutter', 'Dart', 'REST API'], ['Riverpod'], 'Mid', 'OnSite', 115000, 'Android developer, 3 yrs Flutter', {
        cvSnapshotUrl: '/mock-cvs/uploaded-e18.pdf',
        cvSource: 'Uploaded',
        cvFileName: 'E18_Resume_2026.pdf',
        sentAt: '2026-12-06T16:40:00Z',
      }),
    ],
    job_2: [
      card('cand_f55', 'F55', 'RightSwiped', false, 0.83, ['C#', 'ASP.NET Core', 'PostgreSQL'], ['Docker'], 'Mid', 'Hybrid', 115000, '.NET developer focused on APIs', null),
      card('cand_g20', 'G20', 'Applied', false, 0.9, ['C#', 'ASP.NET Core', 'PostgreSQL', 'Docker'], [], 'Senior', 'Hybrid', 138000, 'Backend lead, event-driven systems', {
        cvSnapshotUrl: '/mock-cvs/uploaded-g20.pdf',
        cvSource: 'Uploaded',
        cvFileName: 'G20_CV.pdf',
        sentAt: '2026-12-04T08:05:00Z',
      }),
    ],
    job_3: [],
  };

  for (const job of jobs) {
    job.candidateCount = candidates[job.id]?.length ?? 0;
  }

  return {
    accounts: [
      {
        user: { id: userId, email: DEMO_EMPLOYER.email, role: 'Employer', companyName: 'TechCorp' },
        password: DEMO_EMPLOYER.password,
        company: {
          companyName: 'TechCorp',
          website: 'https://techcorp.example',
          about: 'Consumer apps for 10M people across the Caucasus.',
          contactEmail: 'hiring@techcorp.example',
        },
      },
    ],
    jobs: { [userId]: jobs },
    candidates,
  };
}

function card(
  candidateId: string,
  tag: string,
  stage: CandidateCard['stage'],
  employerInterested: boolean,
  compatibilityScore: number,
  matchedSkills: string[],
  missingSkills: string[],
  experienceLevel: CandidateCard['experienceLevel'],
  workStyle: CandidateCard['workStyle'],
  expectedSalary: number,
  headline: string,
  application: CandidateCard['application'],
): CandidateCard {
  return {
    candidateId,
    anonymousLabel: `Candidate #${tag}`,
    stage,
    employerInterested,
    compatibilityScore,
    matchedSkills,
    missingSkills,
    experienceLevel,
    workStyle,
    expectedSalary,
    headline,
    swipedAt: '2026-12-01T12:00:00Z',
    application,
  };
}

/** Loads the mock database from localStorage (so created jobs survive a reload), or seeds it. */
export function loadMockDb(): MockDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as MockDbState;
    }
  } catch {
    // Storage blocked or corrupt: fall back to fresh seed data.
  }
  return seed();
}

export function saveMockDb(state: MockDbState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Persistence is a convenience only.
  }
}

/** Fresh seed data, used by tests and by "reset demo data". */
export function seedMockDb(): MockDbState {
  return seed();
}
