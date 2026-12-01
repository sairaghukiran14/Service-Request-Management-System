import { NotFoundError } from '../utils/errors.js';
import {
  parseRequestId,
  validateCreateRequest,
  validateListQuery,
  validateUpdateRequest,
} from '../validators/requestValidator.js';

/**
 * Creates Express route handlers for requests and dashboard endpoints.
 * @param {ReturnType<import('../repositories/requestRepository.js').createRequestRepository>} repository
 */
export function createRequestController(repository) {
  return {
    async createRequest(req, res) {
      const payload = validateCreateRequest(req.body);
      const created = await repository.create(payload);
      res.status(201).json({ data: created });
    },

    async getAllRequests(req, res) {
      const filters = validateListQuery(req.query);
      const result = await repository.findAll(filters);
      res.status(200).json({
        data: result.items,
        meta: {
          total: result.total,
          limit: result.limit,
          offset: result.offset,
        },
      });
    },

    async getRequestById(req, res) {
      const id = parseRequestId(req.params.id);
      const request = await repository.findById(id);
      if (!request) {
        throw new NotFoundError(`Request with id ${id} not found`);
      }
      res.status(200).json({ data: request });
    },

    async updateRequest(req, res) {
      const id = parseRequestId(req.params.id);
      const updates = validateUpdateRequest(req.body);
      const updated = await repository.update(id, updates);
      if (!updated) {
        throw new NotFoundError(`Request with id ${id} not found`);
      }
      res.status(200).json({ data: updated });
    },

    async deleteRequest(req, res) {
      const id = parseRequestId(req.params.id);
      const deleted = await repository.deleteById(id);
      if (!deleted) {
        throw new NotFoundError(`Request with id ${id} not found`);
      }
      res.status(200).json({
        message: 'Request deleted successfully',
        id,
      });
    },

    async getDashboard(_req, res) {
      const counts = await repository.getDashboardCounts();
      res.status(200).json({ data: counts });
    },
  };
}
