import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middlewares/auth.middleware.js';
import * as ctrl from './mindmaps.controller.js';

export const mindMapsRouter = Router();

mindMapsRouter.get('/', optionalAuth, ctrl.listMindMaps);
mindMapsRouter.get('/:id', optionalAuth, ctrl.getMindMapDetail);
mindMapsRouter.post('/generate', optionalAuth, ctrl.generateMindMap);
mindMapsRouter.post('/nodes/:nodeId/progress', requireAuth, ctrl.updateNodeProgress);
mindMapsRouter.post('/:id/nodes', requireAuth, ctrl.addNode);
mindMapsRouter.delete('/nodes/:nodeId', requireAuth, ctrl.deleteNode);
