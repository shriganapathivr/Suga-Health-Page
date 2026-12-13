// Runs the doctor pages' original Component classes inside React.
// The classes keep their own state and renderVals(); React draws the result and calls their lifecycle methods.
import { useEffect, useReducer, useRef } from 'react';

export class DCLogic {
  constructor(props) {
    this.props = props || {};
    this.state = {};
    this.__listeners = [];
  }
  setState(patch) {
    const next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = { ...this.state, ...next };
    if (this.__schedule) this.__schedule();
  }
  forceUpdate() {
    if (this.__schedule) this.__schedule();
  }
  // Redraw when the shared data changes (the original pages listened for 'suga_link_updated').
  __listen() {
    const fn = () => this.forceUpdate();
    window.addEventListener('suga_link_updated', fn);
    this.__listeners.push(fn);
  }
  __dispose() {
    for (const fn of this.__listeners) window.removeEventListener('suga_link_updated', fn);
    this.__listeners = [];
  }
}

export function useDC(Component, shared) {
  const [, tick] = useReducer((n) => n + 1, 0);
  const ref = useRef(null);
  if (!ref.current) ref.current = new Component({});
  const inst = ref.current;
  inst.__schedule = tick;

  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      if (inst.componentDidMount) inst.componentDidMount();
    } else if (inst.componentDidUpdate) {
      inst.componentDidUpdate();
    }
  });
  useEffect(() => {
    window.addEventListener('suga_link_updated', tick);
    return () => window.removeEventListener('suga_link_updated', tick);
  }, []);
  useEffect(() => () => {
    if (inst.componentWillUnmount) inst.componentWillUnmount();
    inst.__dispose();
    mounted.current = false;
  }, [inst]);

  return { ...(shared ? shared() : {}), ...(inst.renderVals ? inst.renderVals() : {}) };
}
