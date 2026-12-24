import { z } from 'zod';

export const optNullableStr = (max: number) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : String(v).trim()),
    z.string().max(max).nullable()
  );

export const optDefaultStr = (max: number, fallback = '') =>
  z.preprocess(
    (v) => (v === null || v === undefined || v === '' ? fallback : String(v).trim()),
    z.string().max(max)
  );

export const optNullablePosInt = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().int().positive().nullable()
);

export const optNullableNum = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().nullable()
);
