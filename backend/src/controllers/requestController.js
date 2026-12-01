/**
 * Route handlers for /api/requests and /api/dashboard.
 *
 * Each handler validates input, calls the repository and sends JSON. Errors are
 * thrown rather than sent here: Express 5 forwards thrown errors (including
 * rejected promises) to middleware/errorHandler.js, which builds the response.
 * Permission checks happen earlier, in the routers.
 */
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
    /** POST /api/requests: 201 with the created request. */
    async createRequest(req, res) {
      const payload = validateCreateRequest(req.body);
      const created = await repository.create(payload);
      res.status(201).json({ data: created });
    },

    /** GET /api/requests: one page of requests plus paging and sorting info in `meta`. */
    async getAllRequests(req, res) {
      const filters = validateListQuery(req.query);
      const result = await repository.findAll(filters);
      res.status(200).json({
        data: result.items,
        meta: {
          total: result.total,
          limit: result.limit,
          offset: result.offset,
          sort_by: filters.sortBy,
          order: filters.order,
        },
      });
    },

    /** GET /api/requests/:id: 200, or 404 if it does not exist. */
    async getRequestById(req, res) {
      const id = parseRequestId(req.params.id);
      const request = await repository.findById(id);
      if (!request) {
        throw new NotFoundError(`Request with id ${id} not found`);
      }
      res.status(200).json({ data: request });
    },

    /** PUT /api/requests/:id: partial update; 200 with the updated request, or 404. */
    async updateRequest(req, res) {
      const id = parseRequestId(req.params.id);
      const updates = validateUpdateRequest(req.body);
      const updated = await repository.update(id, updates);
      if (!updated) {
        throw new NotFoundError(`Request with id ${id} not found`);
      }
      res.status(200).json({ data: updated });
    },

    /** DELETE /api/requests/:id: 200 with the deleted id, or 404. */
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

    /** GET /api/dashboard: summary counts and the 5 newest requests. */
    async getDashboard(_req, res) {
      const counts = await repository.getDashboardCounts();
      res.status(200).json({ data: counts });
    },
  };
}
