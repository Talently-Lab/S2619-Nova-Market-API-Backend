import { OrderModel } from '../models/order.model.js';
import { ProductModel } from '../models/product.model.js';
import { ORDER_STATUSES } from '../entities/Order.entity.js';
import { createHttpError } from '../utils/http-error.js';

/** Recalcula stock_status de los productos tras cambiar su stock (fuera de la transacción del pedido). */
async function refreshStockStatus(productIds) {
  for (const id of new Set(productIds)) {
    try {
      await ProductModel.checkStockStatusById(id);
    } catch (err) {
      console.error(`No se pudo actualizar stock_status del producto ${id}:`, err.message);
    }
  }
}

// ─── Tabla de transiciones permitidas ────────────────────────────────────────
// Solo se puede avanzar al estado destino si el estado actual está en la lista.
const ALLOWED_TRANSITIONS = {
  pending:   ['paid', 'cancelled'],
  paid:      ['shipped', 'cancelled'],
  shipped:   ['delivered'],
  delivered: [],           // terminal
  cancelled: [],           // terminal
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildOrderResponse(order) {
  return {
    id: order.id,
    user_id: order.user_id,
    status: order.status,
    total: Number(order.total),
    client_full_name: order.client_full_name ?? null,
    city: order.city ?? null,
    street: order.street ?? null,
    created_at: order.created_at,
    updated_at: order.updated_at,
    items: (order.items ?? []).map((item) => ({
      id: item.id,
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: Number(item.unit_price),
      subtotal: Number(item.unit_price) * item.quantity,
    })),
  };
}

function validateItemsInput(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw createHttpError(400, 'Se requiere al menos un ítem en el pedido.');
  }

  for (const [i, item] of items.entries()) {
    if (!item || typeof item !== 'object') {
      throw createHttpError(400, `El ítem en la posición ${i} no es un objeto válido.`);
    }
    const productId = Number(item.product);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw createHttpError(400, `El ítem en la posición ${i} debe tener un ID de producto válido.`);
    }
    const qty = Number(item.quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      throw createHttpError(400, `El ítem con ID "${item.product}" debe tener "quantity" entero >= 1.`);
    }

    const priceAtPurchase = Number(item.priceAtPurchase);
    if (
      item.priceAtPurchase === undefined
      || item.priceAtPurchase === null
      || item.priceAtPurchase === ''
      || !Number.isFinite(priceAtPurchase)
      || priceAtPurchase < 0
    ) {
      throw createHttpError(400, `El ítem con ID "${item.product}" debe tener "priceAtPurchase" numérico >= 0.`);
    }
  }
}

// ─── Servicios ────────────────────────────────────────────────────────────────

/**
 * POST /api/orders
 * El cliente envía: { items: [{ product: 1, quantity: 2, priceAtPurchase: 10 }] }
 */
export async function createOrder(userId, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createHttpError(400, 'El cuerpo de la solicitud debe ser un objeto JSON válido.');
  }

  validateItemsInput(body.items);

  // Deduplicar por ID, conservando el precio por unidad de la solicitud.
  const deduped = new Map();
  for (const item of body.items) {
    const productId = Number(item.product);
    const existing = deduped.get(productId);
    if (existing) {
      existing.quantity += Number(item.quantity);
    } else {
      deduped.set(productId, {
        quantity: Number(item.quantity),
        priceAtPurchase: Number(item.priceAtPurchase),
      });
    }
  }

  // Validar existencia, estado y stock de cada producto
  const resolvedItems = [];
  for (const [id, item] of deduped.entries()) {
    const product = await OrderModel.findActiveProductById(id);
    if (!product) {
      throw createHttpError(404, `El producto con ID "${id}" no existe o no está disponible.`);
    }
    if (product.stock < item.quantity) {
      throw createHttpError(422, `Stock insuficiente para el producto con ID "${id}". Disponible: ${product.stock}, solicitado: ${item.quantity}.`);
    }
    resolvedItems.push({
      productId: product.id,
      productCode: product.code,
      quantity: item.quantity,
      unitPrice: item.priceAtPurchase,
    });
  }

  const total = typeof body.totalAmount === 'number' && Number.isFinite(body.totalAmount)
    ? body.totalAmount
    : resolvedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  const shippingAddress = body.shippingAddress ?? {};
  const order = await OrderModel.createWithItems(
    userId,
    resolvedItems,
    total,
    shippingAddress,
  );
  await refreshStockStatus(resolvedItems.map((item) => item.productId));
  return buildOrderResponse(order);
}

/**
 * GET /api/orders/my
 * Devuelve las órdenes del usuario autenticado con sus ítems.
 */
export async function getMyOrders(userId) {
  const orders = await OrderModel.findByUserId(userId);
  return orders.map(buildOrderResponse);
}

/**
 * GET /api/orders  (Admin)
 * Paginación y filtro por estado.
 */
export async function getAllOrders(query) {
  const { status, page, limit } = query ?? {};

  if (status !== undefined && !ORDER_STATUSES.includes(status)) {
    throw createHttpError(400, `Estado inválido. Valores permitidos: ${ORDER_STATUSES.join(', ')}.`);
  }

  const pageNum = page !== undefined ? Number(page) : 1;
  const limitNum = limit !== undefined ? Number(limit) : 20;

  if (!Number.isInteger(pageNum) || pageNum < 1) {
    throw createHttpError(400, 'El parámetro "page" debe ser un entero >= 1.');
  }
  if (!Number.isInteger(limitNum) || limitNum < 1) {
    throw createHttpError(400, 'El parámetro "limit" debe ser un entero >= 1.');
  }

  const result = await OrderModel.findAll({ status, page: pageNum, limit: limitNum });
  return {
    data: result.data.map(buildOrderResponse),
    total: result.total,
    page: result.page,
    limit: result.limit,
    totalPages: Math.ceil(result.total / result.limit),
  };
}

/**
 * PATCH /api/orders/:id/status  (Admin)
 * Valida transición y, si cancela, repone stock en la misma transacción.
 */
export async function updateOrderStatus(orderId, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createHttpError(400, 'El cuerpo de la solicitud debe ser un objeto JSON válido.');
  }

  const { status: newStatus } = body;

  if (typeof newStatus !== 'string' || !newStatus.trim()) {
    throw createHttpError(400, 'El campo "status" es obligatorio.');
  }

  if (!ORDER_STATUSES.includes(newStatus)) {
    throw createHttpError(400, `Estado inválido. Valores permitidos: ${ORDER_STATUSES.join(', ')}.`);
  }

  const id = Number(orderId);
  if (!Number.isInteger(id) || id <= 0) {
    throw createHttpError(400, 'El ID de la orden debe ser un entero positivo.');
  }

  const order = await OrderModel.findById(id);
  if (!order) {
    throw createHttpError(404, `No se encontró la orden con ID ${id}.`);
  }

  if (order.status === newStatus) {
    throw createHttpError(422, `La orden ya se encuentra en estado "${newStatus}".`);
  }

  const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(newStatus)) {
    throw createHttpError(
      422,
      `No se puede pasar de "${order.status}" a "${newStatus}". Transiciones válidas desde "${order.status}": ${allowed.length ? allowed.join(', ') : 'ninguna (estado terminal)'}.`,
    );
  }

  const updated = await OrderModel.updateStatus(order, newStatus);
  if (newStatus === 'cancelled') {
    await refreshStockStatus((order.items ?? []).map((item) => item.product_id));
  }
  return buildOrderResponse(updated);
}
