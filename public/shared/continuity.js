/**
 * Shared UI continuity primitives:
 * - EpochGate: drops late async responses once a newer navigation/mutation starts.
 * - ImeGuard: defers reactive updates while composition is active on an input.
 * - reconcileKeyedChildren: in-place keyed DOM reconciliation preserving existing node identity.
 */

export class EpochGate {
  constructor() {
    this._epoch = 0;
  }

  next() {
    this._epoch += 1;
    return this._epoch;
  }

  current() {
    return this._epoch;
  }

  isCurrent(token) {
    return token === this._epoch;
  }

  invalidate() {
    this._epoch += 1;
    return this._epoch;
  }
}

export class ImeGuard {
  constructor() {
    this._composing = false;
    this._pending = null;
  }

  isComposing() {
    return this._composing;
  }

  onCompositionStart() {
    this._composing = true;
  }

  onCompositionEnd() {
    this._composing = false;
    const fn = this._pending;
    this._pending = null;
    if (typeof fn === "function") fn();
  }

  runOrDefer(fn) {
    if (this._composing) {
      this._pending = fn;
      return false;
    }
    fn();
    return true;
  }
}

export function reconcileKeyedChildren(container, items, { getKey, createNode, updateNode }) {
  const existingByKey = new Map();
  for (const child of Array.from(container.children)) {
    const key = child.dataset?.key;
    if (key !== undefined) existingByKey.set(key, child);
  }

  const nextKeys = new Set();
  const orderedNodes = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const key = String(getKey(item, i));
    nextKeys.add(key);
    let node = existingByKey.get(key);
    if (!node) {
      node = createNode(item, i);
      if (node.dataset) node.dataset.key = key;
    } else if (typeof updateNode === "function") {
      updateNode(node, item, i);
    }
    orderedNodes.push(node);
  }

  for (const [key, node] of existingByKey.entries()) {
    if (!nextKeys.has(key)) {
      node.remove();
    }
  }

  for (let i = 0; i < orderedNodes.length; i++) {
    const desired = orderedNodes[i];
    const currentAtPos = container.children[i];
    if (currentAtPos !== desired) {
      container.insertBefore(desired, currentAtPos || null);
    }
  }

  return orderedNodes;
}
