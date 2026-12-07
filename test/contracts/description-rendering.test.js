const fs = require('node:fs');
const path = require('node:path');
const nunjucks = require('nunjucks');
const yaml = require('yaml');
const {repositoryRoot} = require('../helpers/paths');

const description = 'Team\'s "service": 1 & 2\n  annotations:\n    injected: true\n# follow-up 😀';
const environment = new nunjucks.Environment(null, {
  autoescape: true,
  tags: {variableStart: '${{', variableEnd: '}}'},
});

function render(file) {
  const source = fs.readFileSync(path.join(repositoryRoot, 'skeletons', file), 'utf8');
  return environment.renderString(source, {values: {description}});
}

test.each(['api/catalog', 'system/base', 'component/base'])(
  'the %s catalog description remains a scalar',
  directory => {
    const catalog = yaml.parse(render(directory + '/catalog-info.yaml'));
    expect(catalog.metadata.description).toBe(description);
    expect(catalog.metadata.annotations).not.toHaveProperty('injected');
  },
);

test('a Component description preserves JSON syntax and data', () => {
  const project = JSON.parse(render('component/implementations/nodejs-openapi/package.json'));
  expect(project.description).toBe(description);
  expect(project).not.toHaveProperty('injected');
});
