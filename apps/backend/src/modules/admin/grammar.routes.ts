import { Router } from 'express';
import * as grammarController from './grammar.controller.js';

export const adminGrammarRouter = Router();
export const adminSentencesRouter = Router();

adminGrammarRouter.get('/', grammarController.listGrammar);
adminGrammarRouter.get('/:id', grammarController.getGrammar);
adminGrammarRouter.post('/', grammarController.createGrammar);
adminGrammarRouter.put('/:id', grammarController.updateGrammar);
adminGrammarRouter.delete('/:id', grammarController.deleteGrammar);

adminSentencesRouter.get('/', grammarController.listSentences);
adminSentencesRouter.get('/:id', grammarController.getSentence);
adminSentencesRouter.post('/', grammarController.createSentence);
adminSentencesRouter.put('/:id', grammarController.updateSentence);
adminSentencesRouter.delete('/:id', grammarController.deleteSentence);
