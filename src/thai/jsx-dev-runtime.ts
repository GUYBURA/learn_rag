// The development twin of jsx-runtime.ts.

import { jsxDEV as reactJsxDEV } from 'react/jsx-dev-runtime'
import { withThaiBreaks } from './breaks'

export { Fragment, type JSX } from 'react/jsx-dev-runtime'

export const jsxDEV: typeof reactJsxDEV = (type, props, key, isStatic, source, self) =>
  reactJsxDEV(type, withThaiBreaks(type, props), key, isStatic, source, self)
