import { Router } from 'express';
import * as kanjiController from './kanji.controller.js';

export const adminKanjiRouter = Router();
export const adminRadicalsRouter = Router();

adminKanjiRouter.get('/', kanjiController.listKanji);
adminKanjiRouter.get('/:id', kanjiController.getKanji);
adminKanjiRouter.post('/', kanjiController.createKanji);
adminKanjiRouter.put('/:id', kanjiController.updateKanji);
adminKanjiRouter.delete('/:id', kanjiController.deleteKanji);

adminRadicalsRouter.get('/', kanjiController.listRadicals);
adminRadicalsRouter.get('/:id', kanjiController.getRadical);
adminRadicalsRouter.post('/', kanjiController.createRadical);
adminRadicalsRouter.put('/:id', kanjiController.updateRadical);
adminRadicalsRouter.delete('/:id', kanjiController.deleteRadical);
