import assert from 'node:assert/strict';
import { handler } from '../functions/api.mjs';

async function request(path, method = 'GET', body, token) {
  return handler({
    httpMethod: method,
    path: '/api' + path,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: 'Bearer ' + token } : {})
    },
    body: body ? JSON.stringify(body) : null,
    isBase64Encoded: false,
    queryStringParameters: {}
  }, {});
}

const health = await request('/health');
assert.equal(health.statusCode, 200);
const login = await request('/auth/login', 'POST', {
  email: 'demo@sweety.test',
  password: 'SweetyDemo123!'
});
assert.equal(login.statusCode, 200, login.statusCode === 200 ? undefined : login.body);
const { token } = JSON.parse(login.body);
assert.ok(token);
const report = await request('/reports', 'GET', undefined, token);
assert.equal(report.statusCode, 200);
assert.ok(JSON.parse(report.body).daily);
console.log('Netlify function health, PostgreSQL login and reports passed.');
