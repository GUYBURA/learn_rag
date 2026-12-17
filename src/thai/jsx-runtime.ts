// The site's JSX runtime (tsconfig jsxImportSource, vite react plugin): React's, plus Thai word breaks for every
// string rendered by an HTML element, a fragment or a motion component. See breaks.ts.

import { jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime'
import { withThaiBreaks } from './breaks'

export { Fragment, type JSX } from 'react/jsx-runtime'

export const jsx: typeof reactJsx = (type, props, key) => reactJsx(type, withThaiBreaks(type, props), key)
export const jsxs: typeof reactJsxs = (type, props, key) => reactJsxs(type, withThaiBreaks(type, props), key)
