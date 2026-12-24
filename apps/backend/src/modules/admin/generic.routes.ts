import { Router } from 'express';
import * as genericController from './generic.controller.js';

export { getResourceCatalog } from './generic.service.js';

export const adminGenericRouter = Router();

adminGenericRouter.get('/:resource', genericController.listResource);
adminGenericRouter.get('/:resource/:id', genericController.getResourceDetail);
adminGenericRouter.post('/:resource', genericController.createResource);
adminGenericRouter.put('/:resource/:id', genericController.updateResource);
adminGenericRouter.delete('/:resource/:id', genericController.deleteResource);
