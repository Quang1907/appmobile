import type { Point2D } from "@sakura/shared";
import { z } from "zod";

export const SearchScopeEnum = z.enum([
  "all",
  "vocabulary",
  "kanji",
  "grammar",
  "lessons",
  "radicals",
]);

export type SearchScope = z.infer<typeof SearchScopeEnum>;

export const SearchQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  scope: SearchScopeEnum.default("all"),
  jlpt: z.enum(["ALL", "N5", "N4", "N3", "N2", "N1"]).default("ALL"),
  limit: z.coerce.number().int().min(1).max(60).default(20),
});

export type SearchQueryInput = z.infer<typeof SearchQuerySchema>;

export const HandwritingQuerySchema = z.object({
  strokes: z
    .array(
      z
        .array(
          z.object({
            x: z.number().finite(),
            y: z.number().finite(),
          }),
        )
        .min(1),
    )
    .min(1)
    .max(32),
  limit: z.coerce.number().int().min(1).max(24).default(14),
});

export type HandwritingQueryInput = z.infer<typeof HandwritingQuerySchema>;

export interface NormalizedKanjiTemplate {
  id: number;
  characterJa: string;
  hanViet: string;
  meaningVi: string;
  strokeCount: number;
  jlptCode: string;
  strokes: Point2D[][];
}
