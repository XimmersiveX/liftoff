// A link to another page of this site: a real <a href>, so it opens in a new tab or copies like any
// link, but a plain click changes the page without a reload.

import type { AnchorHTMLAttributes, MouseEvent } from 'react'
import { isLocalClick, navigate, useRoute, type Route } from '../lib/router.ts'

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: Route }

export function Link({ to, onClick, target, children, ...rest }: Props) {
  const { href } = useRoute()
  const address = href(to)
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (!isLocalClick(e, target)) return
    e.preventDefault()
    navigate(address)
  }
  return (
    <a href={address} target={target} onClick={click} {...rest}>
      {children}
    </a>
  )
}
