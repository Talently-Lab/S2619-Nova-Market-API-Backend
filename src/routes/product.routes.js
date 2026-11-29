import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';
import {
  getProducts,
  getProductCategories,
  getProduct,
  postProduct,
  putProduct,
  deleteProductHandler,
} from '../controllers/product.controller.js';

const router = Router();

// ── Rutas públicas ────────────────────────────────────────────────────────────
// IMPORTANTE: /categories debe ir antes de /:id para que Express no la tome como ID.
router.get('/categories', getProductCategories);
router.get('/', getProducts);
router.get('/:id', getProduct);

// ── Rutas de administración (solo Admin) ─────────────────────────────────────
router.post('/', authenticate, requireRole('Admin'), postProduct);
router.put('/:id', authenticate, requireRole('Admin'), putProduct);
router.delete('/:id', authenticate, requireRole('Admin'), deleteProductHandler);

export default router;
