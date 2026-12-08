// Shared contracts between the recruiter dashboard and the backend API (see front.md / back.md).
// Every feature imports its types from here so the mock backend and the real API stay swappable.

export type Role = 'Seeker' | 'Employer';
export type ExperienceLevel = 'Junior' | 'Mid' | 'Senior' | 'Lead';
export type WorkStyle = 'Remote' | 'Hybrid' | 'OnSite';
export type JobStatus = 'Active' | 'Draft';

export const EXPERIENCE_LEVELS: readonly ExperienceLevel[] = ['Junior', 'Mid', 'Senior', 'Lead'];
export const WORK_STYLES: readonly WorkStyle[] = ['Remote', 'Hybrid', 'OnSite'];

/** The signed-in user as returned by /api/auth/login, /api/auth/register and /api/auth/me. */
export interface CurrentUser {
  id: string;
  email: string;
  role: Role;
  companyName: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

/** Registering on the dashboard always creates an Employer together with its company profile. */
export interface RegisterRequest {
  email: string;
  password: string;
  companyName: string;
  website: string;
}

/** GET/POST /api/profile/employer */
export interface CompanyProfile {
  companyName: string;
  website: string;
  about: string;
  /** Where application emails with CVs are delivered. */
  contactEmail: string;
}

/** A vacancy as the employer manages it. GET /api/jobs, GET /api/jobs/{id}. */
export interface JobPosting {
  id: string;
  title: string;
  oneLinePitch: string;
  requiredSkills: string[];
  salaryMin: number;
  salaryMax: number;
  experienceLevel: ExperienceLevel;
  workStyle: WorkStyle;
  status: JobStatus;
  createdAt: string; // ISO-8601 UTC
  /** Number of candidates in this job's pipeline (all columns). */
  candidateCount: number;
}

/** Body of POST /api/jobs and PUT /api/jobs/{id}. */
export type JobPostingInput = Omit<JobPosting, 'id' | 'createdAt' | 'candidateCount'>;

/** Pipeline column a candidate card sits in. */
export type CandidateStage = 'RightSwiped' | 'Matched' | 'Applied';
export const CANDIDATE_STAGES: readonly CandidateStage[] = ['RightSwiped', 'Matched', 'Applied'];

export type CvSource = 'Generated' | 'Uploaded';

/** The CV that was emailed with an application; the snapshot URL never changes after sending. */
export interface ApplicationCv {
  cvSnapshotUrl: string;
  cvSource: CvSource;
  cvFileName: string;
  sentAt: string; // ISO-8601 UTC
}

/**
 * An anonymized candidate in a job's pipeline. GET /api/jobs/{id}/candidates.
 * Deliberately carries no name: recruiters judge fit before identity.
 */
export interface CandidateCard {
  candidateId: string;
  /** Stable pseudonym shown instead of a name, e.g. "Candidate #A3F". */
  anonymousLabel: string;
  stage: CandidateStage;
  /** True once the employer clicked "Interested" (employer right-swipe). */
  employerInterested: boolean;
  /** 0..1 compatibility score computed by the backend. */
  compatibilityScore: number;
  /** Job's required skills the candidate has. */
  matchedSkills: string[];
  /** Job's required skills the candidate lacks. */
  missingSkills: string[];
  experienceLevel: ExperienceLevel;
  workStyle: WorkStyle;
  expectedSalary: number;
  headline: string;
  swipedAt: string; // ISO-8601 UTC
  /** Present only for candidates in the Applied column. */
  application: ApplicationCv | null;
}

export type SwipeDirection = 'Right' | 'Left';

/** Body of POST /api/jobs/{id}/swipe. The response is the updated CandidateCard. */
export interface EmployerSwipeRequest {
  candidateId: string;
  direction: SwipeDirection;
}

/** RFC 7807-ish error body returned by the API (and the mock backend). */
export interface ApiProblem {
  status: number;
  title: string;
  detail?: string;
}
