import { Router } from 'express';

export function createRequestRouter(controller) {
  const router = Router();

  router.post('/', controller.createRequest);
  router.get('/', controller.getAllRequests);
  router.get('/:id', controller.getRequestById);
  router.put('/:id', controller.updateRequest);
  router.delete('/:id', controller.deleteRequest);

  return router;
}
