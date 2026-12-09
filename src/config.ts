// Where liftoff's own GitHub repo lives: submissions, updates and reports are issues there.
// The repo doesn't exist yet; this is the planned name.
export const LIFTOFF_REPO = 'XimmersiveX/liftoff'

const issues = `https://github.com/${LIFTOFF_REPO}/issues/new`

/** Opens the "list my app" issue form. */
export const SUBMIT_URL = `${issues}?template=listing.yml`

/** Opens the "I pushed an update, please verify it" form for a listing. */
export const verifyUrl = (id: string) => `${issues}?template=verify.yml&listing=${encodeURIComponent(id)}`

/** Opens the "report something suspicious" form for a listing. */
export const reportUrl = (id: string) => `${issues}?template=report.yml&listing=${encodeURIComponent(id)}`

/** Links that leave liftoff open in a new tab. */
export const OUT = { target: '_blank', rel: 'noopener' } as const

export const profileUrl = (login: string) => `https://github.com/${login}`
export const repoUrl = (repo: string) => `https://github.com/${repo}`
export const commitUrl = (repo: string, sha: string) => `https://github.com/${repo}/commit/${sha}`
export const compareUrl = (repo: string, from: string, to: string) => `https://github.com/${repo}/compare/${from}...${to}`

/** liftoff's own source, and the form a maker uses to take their listing down. */
export const SOURCE_URL = `https://github.com/${LIFTOFF_REPO}`
export const REMOVE_URL = `${issues}?template=remove.yml`
