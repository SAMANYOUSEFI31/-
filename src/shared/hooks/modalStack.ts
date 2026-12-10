/**
 * Global stack of open modal layers. Escape / Back / Tab-trap act only on the topmost
 * layer (product rule: «Escape و Back فقط بالاترین لایه را ببندند»).
 * Window capture listeners fire in registration order, so without this the OUTER
 * dialog (registered first) would close before a nested one.
 */
const stack: symbol[] = [];

export function pushModal(token: symbol): void {
  removeModal(token);
  stack.push(token);
}

export function removeModal(token: symbol): void {
  const i = stack.lastIndexOf(token);
  if (i >= 0) stack.splice(i, 1);
}

export function isModalTopmost(token: symbol): boolean {
  return stack.length > 0 && stack[stack.length - 1] === token;
}
