import base from '@codequest/config/eslint/base';

export default [...base, { ignores: ['playwright-report/**', 'test-results/**'] }];
