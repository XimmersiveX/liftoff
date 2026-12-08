// Apps launched with liftoff's help. Each entry is approved by hand before it's added here.
export interface ShowcaseApp {
  name: string
  url: string
  /** One sentence, in the builder's words. */
  blurb: string
  builder: string
}

export const SHOWCASE: ShowcaseApp[] = []
