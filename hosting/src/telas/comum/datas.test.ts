import { expect, test } from 'vitest';
import { dataValida } from './datas.ts';

test('a data vai de 2000 a 2099, e tem de existir', () => {
  expect(['1999-12-31', '2000-01-01', '2099-12-31', '2100-01-01', '2026-02-30', ''].map(dataValida)).toEqual([false, true, true, false, false, false]);
});
