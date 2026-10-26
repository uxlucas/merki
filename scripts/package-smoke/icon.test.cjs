// Runs under Jest 30 with no config at all: CommonJS test file, default resolver and transform.
test('merki-icons loads in a default (CommonJS) Jest setup', () => {
  const { CalendarIcon } = require('merki-icons');
  const { createElement } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  expect(require.resolve('merki-icons')).toMatch(/index\.cjs$/);
  expect(renderToStaticMarkup(createElement(CalendarIcon))).toContain('merki-calendar');
});
