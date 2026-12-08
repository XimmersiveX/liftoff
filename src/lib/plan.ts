// Turns a check report into a launch plan: fix what blocks, then exact steps on one host,
// then an optional domain. Click paths name what each dashboard calls things; they change over
// time, so each host notes when its steps were last walked.

import type { Finding, Report, Stack } from './types'

export type HostId = 'vercel' | 'netlify'

export interface Host {
  id: HostId
  name: string
  /** Sign-up page. Swap in an affiliate link here once there is one, and say so on the page. */
  signupUrl: string
  /** When a person last walked these steps on the real dashboard; null if never. */
  lastWalked: string | null
  /** The free address every project gets, e.g. ".vercel.app". */
  appDomain: string
  /** From the dashboard to the build settings. */
  importSteps: string[]
  /** For apps with their own pages (React Router): what makes a refresh on /about work. */
  spaRewrite: Step
}

const ROUTER = 'Your app has pages of its own (React Router). So that refreshing a page like /about works online,'

export const HOSTS: Record<HostId, Host> = {
  vercel: {
    id: 'vercel',
    name: 'Vercel',
    signupUrl: 'https://vercel.com/signup',
    lastWalked: null,
    appDomain: '.vercel.app',
    importSteps: [
      'On your dashboard choose "Add New…", then "Project".',
      'Find your repo in the "Import Git Repository" list and press "Import". If it isn\'t listed, use the link there to give Vercel access to it.',
      'Vercel usually fills in the settings by itself. Check these before you deploy:',
    ],
    spaRewrite: {
      text: `${ROUTER} add this file as vercel.json next to package.json:`,
      copy: '{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }',
    },
  },
  netlify: {
    id: 'netlify',
    name: 'Netlify',
    signupUrl: 'https://app.netlify.com/signup',
    lastWalked: null,
    appDomain: '.netlify.app',
    importSteps: [
      'On your dashboard choose "Add new project", then "Import an existing project", then GitHub.',
      'Pick your repo from the list. If it isn\'t there, use the link to give Netlify access to it.',
      'Check the build settings Netlify filled in:',
    ],
    spaRewrite: {
      text: `${ROUTER} add a file called _redirects inside your public folder with this line:`,
      copy: '/*    /index.html   200',
    },
  },
}

export interface Registrar {
  name: string
  url: string
  note: string
}

export const REGISTRARS: Registrar[] = [
  { name: 'Cloudflare', url: 'https://www.cloudflare.com/products/registrar/', note: 'sells domains at cost, with no markup on renewals' },
  { name: 'Porkbun', url: 'https://porkbun.com/', note: 'low prices and a simple dashboard' },
  { name: 'Namecheap', url: 'https://www.namecheap.com/', note: 'well known, with frequent first-year discounts' },
]

export interface Step {
  text: string
  /** Something to copy exactly (a setting, a command). */
  copy?: string
  link?: { label: string; url: string }
  /** A prompt to paste into the user's AI. */
  prompt?: string
}

export interface PlanSection {
  id: string
  title: string
  intro?: string
  steps: Step[]
}

export interface LaunchPlan {
  /** Findings that must be fixed before launch. */
  blockers: number
  host: Host
  sections: PlanSection[]
}

function buildSettings(stack: Stack): Step[] {
  const root = stack.root
  const steps: Step[] = []
  if (root) steps.push({ text: 'Set the root directory to your app\'s folder:', copy: root })
  if (stack.kind === 'vite-react') {
    steps.push({ text: 'Build command:', copy: 'npm run build' })
    steps.push({ text: 'Output (publish) directory:', copy: stack.outDir })
  } else {
    steps.push({ text: 'Leave the build command empty: a plain site has nothing to build.' })
    steps.push({ text: 'Output (publish) directory: leave it as the top level, or:', copy: '.' })
  }
  return steps
}

function hostSteps(host: Host, stack: Stack): Step[] {
  const steps: Step[] = [
    {
      text: `Make a free ${host.name} account. Choose "Continue with GitHub" so ${host.name} can see your repos.`,
      link: { label: `Sign up at ${host.name}`, url: host.signupUrl },
    },
    ...host.importSteps.map((text) => ({ text })),
    ...buildSettings(stack),
  ]
  if (stack.kind === 'vite-react' && stack.usesRouter) steps.push(host.spaRewrite)
  return steps
}

function envSteps(host: Host, stack: Stack): PlanSection | null {
  if (!stack.envVars.length) return null
  return {
    id: 'env',
    title: 'Give the host your settings',
    intro: `Your code reads ${stack.envVars.length} setting${stack.envVars.length > 1 ? 's' : ''} from a .env file, which stays on your computer. The host needs ${stack.envVars.length > 1 ? 'them' : 'it'} too, or those parts of your app won't work.`,
    steps: [
      { text: `In ${host.name}, open "Environment Variables" (on the import screen, or later in the project's settings) and add each of these with the same value as in your .env file:` },
      ...stack.envVars.map((v) => ({ text: 'Name:', copy: v })),
      { text: 'Every VITE_ value ends up visible in your site\'s code. That\'s fine for addresses and public keys (like a Supabase anon key), never for secret ones.' },
    ],
  }
}

export function makePlan(report: Report, hostId: HostId = 'vercel'): LaunchPlan {
  const host = HOSTS[hostId]
  const { stack, findings } = report
  const blockers = findings.filter((f) => f.severity === 'blocker')
  const sections: PlanSection[] = []

  if (blockers.length) {
    sections.push({
      id: 'fix',
      title: `Fix ${blockers.length === 1 ? 'one thing' : `${blockers.length} things`} first`,
      intro: 'Paste each prompt into the AI you built with. It can see your code and make the change. Then commit and push, and check again here.',
      steps: blockers.map(fixStep),
    })
  }

  sections.push({ id: 'host', title: `Put it on ${host.name}`, steps: hostSteps(host, stack) })

  const env = envSteps(host, stack)
  if (env) sections.push(env)

  sections.push({
    id: 'launch',
    title: 'Launch',
    steps: [
      { text: `Press "Deploy". In a minute or two ${host.name} gives you a web address ending in ${host.appDomain}. Open it: that's your app, online.` },
      { text: 'From now on, every time you push to GitHub, the site updates by itself.' },
      {
        text: 'If the deploy fails, copy the error from the build log and ask your AI:',
        prompt: `My ${stack.noun} failed to deploy on ${host.name}. Here is the build log:\n\n[paste the log here]\n\nExplain what went wrong in plain words and help me fix it.`,
      },
    ],
  })

  sections.push({
    id: 'domain',
    title: 'Your own name (optional)',
    intro: 'A .com name usually costs about $10 to $15 a year. You can add one any time; the free address keeps working either way.',
    steps: [
      ...REGISTRARS.map((r) => ({ text: `${r.name}: ${r.note}.`, link: { label: `Search names at ${r.name}`, url: r.url } })),
      { text: `After buying it, open your project in ${host.name}, go to "Domains", and add it. ${host.name} shows the exact records to copy into your registrar's DNS settings.` },
    ],
  })

  return { blockers: blockers.length, host, sections }
}

function fixStep(f: Finding): Step {
  return { text: `${f.title}${f.files.length ? ` (${f.files.slice(0, 3).join(', ')}${f.files.length > 3 ? ', …' : ''})` : ''}.`, prompt: f.prompt }
}

