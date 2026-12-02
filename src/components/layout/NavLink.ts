import { createLink } from '@tanstack/react-router'
import { NavAnchor } from './NavAnchor'

/** Router link whose `aria-current` is controlled through the `isCurrent` prop. */
export const NavLink = createLink(NavAnchor)
