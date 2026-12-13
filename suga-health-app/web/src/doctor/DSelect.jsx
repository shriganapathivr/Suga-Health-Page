// A <select> whose chosen option is marked on the option itself (as the approved templates do),
// turned into React's value on the select.
import { Children, Fragment, cloneElement, isValidElement } from 'react';

export default function DSelect({ children, ...props }) {
  let value;
  const walk = (list) => Children.map(list, (c) => {
    if (!isValidElement(c)) return c;
    if (c.type === 'option') {
      const { 'data-sel': sel, ...rest } = c.props;
      if (sel && value === undefined) value = rest.value !== undefined ? rest.value : Children.toArray(rest.children).join('');
      return cloneElement(c, { 'data-sel': undefined });
    }
    if (c.type === Fragment) return <Fragment key={c.key}>{walk(c.props.children)}</Fragment>;
    return c;
  });
  const kids = walk(children);
  return props.onChange
    ? <select {...props} value={value ?? ''}>{kids}</select>
    : <select {...props} defaultValue={value}>{kids}</select>;
}
