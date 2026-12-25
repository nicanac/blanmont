/**
 * Addresses of « Le Brevet ». Light on purpose: the site header and the server guard read it on every page.
 */
export const BREVET_HOME = '/brevet';
export const BREVET_REVIEW = '/brevet/revision';
export const BREVET_CERTIFICATE = '/brevet/certificat';
export const BREVET_EXAM = '/brevet/epreuve';
export const BREVET_FREE = '/brevet/libre';

const PRACTICE = /^\/brevet\/(?!revision(?:\/|$)|certificat(?:\/|$))[a-z0-9-]+\/?$/;

/** True for the pages that show the real screens with invented data (missions, exam, free practice). */
export const isPracticePath = (pathname: string | null | undefined): boolean => PRACTICE.test(pathname ?? '');

export const missionHref = (id: string): string => `${BREVET_HOME}/${id}`;

/** Keys of « Le Brevet » in the browser storage; everything else the practice screens store is kept apart. */
export const STORAGE_PREFIX = 'brevet:';

/** « Le Brevet du comité »: the same for the officers, in the real back office on an invented club. */
export const COMMITTEE_HOME = '/admin/brevet';
export const COMMITTEE_EXAM = '/admin/brevet/epreuve';
export const COMMITTEE_FREE = '/admin/brevet/libre';
export const COMMITTEE_REVIEW = '/admin/brevet/revision';
export const COMMITTEE_CERTIFICATE = '/admin/brevet/certificat';
export const COMMITTEE_API = '/api/brevet/comite';

export const committeeHref = (id: string): string => `${COMMITTEE_HOME}/${id}`;

/** The hub and its pages: about the course, never part of the practice. */
export const isCommitteeCoursePath = (pathname: string): boolean => pathname === COMMITTEE_HOME || pathname.startsWith(`${COMMITTEE_HOME}/`);
