/*
 * Runs a prototype file (.dc.html) in any browser, without Claude's Design canvas.
 * build.mjs puts React in front of this and saves the pair as support.js. On the canvas, the canvas's own
 * support.js is used instead, so never publish this one.
 *
 * Covers only what prototype.dc.html uses: {{path}} lookups, <sc-if>, <sc-for>, events and <helmet>.
 * Add ?scheme=dusk (light) or ?scheme=night (dark) to the address to override a screen's theme.
 */
document.addEventListener('DOMContentLoaded', () => {
  const src = document.querySelector('x-dc');
  const script = document.querySelector('script[data-dc-script]');
  const size = JSON.parse(script.dataset.props).$preview;
  const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  // The HTML parser lowercases attribute names; React wants these back.
  const NAMES = { class: 'className', for: 'htmlFor', onclick: 'onClick', onchange: 'onChange', onmouseenter: 'onMouseEnter', autocapitalize: 'autoCapitalize', autocomplete: 'autoComplete', inputmode: 'inputMode' };

  const look = (path, scope) => {
    if (path === 'true' || path === 'false') return path === 'true';
    return path.split('.').reduce((v, k) => (v == null ? undefined : v[k]), scope);
  };
  const fill = (text, scope) => {
    const whole = text.match(/^\{\{\s*([\w$.]+)\s*\}\}$/);
    return whole ? look(whole[1], scope) : text.replace(/\{\{\s*([\w$.]+)\s*\}\}/g, (_, p) => look(p, scope) ?? '');
  };
  const css = (text) => {
    const out = {};
    for (const rule of text.split(';')) {
      const i = rule.indexOf(':');
      if (i < 0) continue;
      const k = rule.slice(0, i).trim();
      out[k.startsWith('--') ? k : camel(k)] = rule.slice(i + 1).trim();
    }
    return out;
  };

  const kids = (node, scope) => [...node.childNodes].map((n, i) => walk(n, scope, i));
  function walk(node, scope, key) {
    if (node.nodeType === 3) return node.data.includes('{{') ? fill(node.data, scope) : node.data;
    if (node.nodeType !== 1) return null;
    const tag = node.localName;
    if (tag === 'helmet') return null;
    if (tag === 'sc-if') return fill(node.getAttribute('value'), scope) ? React.createElement(React.Fragment, { key }, ...kids(node, scope)) : null;
    if (tag === 'sc-for') {
      const as = node.getAttribute('as');
      const list = fill(node.getAttribute('list'), scope) || [];
      return React.createElement(React.Fragment, { key }, ...list.map((item, $index) => React.createElement(React.Fragment, { key: $index }, ...kids(node, { ...scope, [as]: item, $index }))));
    }
    const props = { key };
    for (const { name, value } of node.attributes) {
      const v = fill(value, scope);
      if (name === 'style') props.style = css(String(v));
      else props[NAMES[name] || (/^(aria|data)-/.test(name) ? name : camel(name))] = v;
    }
    return React.createElement(tag, props, ...kids(node, scope));
  }

  class DCLogic extends React.Component {
    render() {
      return kids(src, this.renderVals());
    }
  }
  const Component = new Function('DCLogic', script.textContent + '\nreturn Component;')(DCLogic);

  const helmet = src.querySelector('helmet');
  if (helmet) document.head.append(...helmet.childNodes);
  src.remove();
  const frame = document.createElement('div');
  frame.style.cssText = `position:relative;overflow:hidden;margin:0 auto;width:${size.width}px;height:${size.height}px`;
  document.body.append(frame);
  const scheme = new URLSearchParams(location.search).get('scheme');
  ReactDOM.createRoot(frame).render(React.createElement(Component, scheme ? { scheme } : {}));
});
