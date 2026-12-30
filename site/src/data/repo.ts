export const SITE_URL = 'https://lang-bench.dev';
export const REPO_URL = 'https://github.com/terraphim/lang-bench';
export const BANNER_ALT = 'Bench press or be benched. An orange crab lifts a barbell surrounded by binary digits.';

/** Link to a folder of the repository, on the main branch. */
export const repoTree = (path: string) => `${REPO_URL}/tree/main/${path}`;

/** Link to a file of the repository, on the main branch. */
export const repoFile = (path: string) => `${REPO_URL}/blob/main/${path}`;
