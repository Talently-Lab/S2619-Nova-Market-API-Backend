import { ProductModel } from '../models/product.model.js';
import { createHttpError } from '../utils/http-error.js';

// ─── Helpers de validación ────────────────────────────────────────────────────

const REQUIRED_CREATE_FIELDS = ['code', 'name', 'price'];
const ROLE_ID_MAP = {
  1: 'Usuario',
  2: 'Admin',
};

function resolveRoleName(payload) {
  if (typeof payload?.roleDescription === 'string' && payload.roleDescription.trim()) {
    return payload.roleDescription.trim();
  }

  const roleId = Number(payload?.roleId);
  if (Number.isInteger(roleId) && ROLE_ID_MAP[roleId]) {
    return ROLE_ID_MAP[roleId];
  }

  throw createHttpError(500, 'no se pudo obtener el rol del usuario');
}

function validateProductBody(body, { isUpdate = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createHttpError(400, 'El cuerpo de la solicitud debe ser un objeto JSON válido.');
  }

  if (!isUpdate) {
    for (const field of REQUIRED_CREATE_FIELDS) {
      if (body[field] === undefined || body[field] === null || String(body[field]).trim() === '') {
        throw createHttpError(400, `El campo "${field}" es obligatorio.`);
      }
    }
  }

  if (body.code !== undefined) {
    if (typeof body.code !== 'string' || !body.code.trim()) {
      throw createHttpError(400, 'El campo "code" debe ser un string no vacío.');
    }
  }

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      throw createHttpError(400, 'El campo "name" debe ser un string no vacío.');
    }
  }

  if (body.price !== undefined) {
    const price = Number(body.price);
    if (Number.isNaN(price) || price < 0) {
      throw createHttpError(400, 'El campo "price" debe ser un número >= 0.');
    }
  }

  if (body.stock !== undefined) {
    const stock = Number(body.stock);
    if (!Number.isInteger(stock) || stock < 0) {
      throw createHttpError(400, 'El campo "stock" debe ser un entero >= 0.');
    }
  }
}

function sanitizeProductData(body, { isUpdate = false } = {}) {
  const allowed = ['code', 'name', 'description', 'price', 'image_url', 'stock', 'stock_status', 'public', 'is_published', 'category_id', 'category_name', 'is_active'];
  const data = {};
  for (const key of allowed) {
    if (body[key] !== undefined) {
      data[key] = body[key];
    }
  }

  if (data.is_published !== undefined) {
    data.public = data.is_published;
    delete data.is_published;
  }

  if (data.price !== undefined) data.price = Number(data.price);
  if (data.stock !== undefined) data.stock = Number(data.stock);
  if (data.code !== undefined) data.code = String(data.code).trim();
  if (data.name !== undefined) data.name = String(data.name).trim();
  if (data.category_name !== undefined) data.category_name = String(data.category_name).trim() || null;

  return data;
}

function validateProductId(id) {
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    throw createHttpError(400, 'El ID del producto debe ser un entero positivo.');
  }
  return productId;
}

function buildProductResponse(product) {
  return {
    id: product.id,
    code: product.code,
    name: product.name,
    description: product.description ?? null,
    price: Number(product.price),
    image_url: product.image_url ?? null,
    stock: product.stock,
    stock_status: product.stock_status ?? null,
    public: product.public,
    category_name: product.category_name ?? null,
    is_active: product.is_active,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

// ─── Servicios ────────────────────────────────────────────────────────────────

export async function listProducts(query, user) {
  const {
    category,
    search,
    min_price,
    max_price,
    order_by,
    order_dir,
    page,
    limit,
  } = query ?? {};

  const minPrice = min_price !== undefined ? Number(min_price) : undefined;
  const maxPrice = max_price !== undefined ? Number(max_price) : undefined;

  if (minPrice !== undefined && (Number.isNaN(minPrice) || minPrice < 0)) {
    throw createHttpError(400, 'El parámetro "min_price" debe ser un número >= 0.');
  }
  if (maxPrice !== undefined && (Number.isNaN(maxPrice) || maxPrice < 0)) {
    throw createHttpError(400, 'El parámetro "max_price" debe ser un número >= 0.');
  }
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw createHttpError(400, '"min_price" no puede ser mayor que "max_price".');
  }

  const pageNum = page !== undefined ? Number(page) : 1;
  const limitNum = limit !== undefined ? Number(limit) : 20;

  if (!Number.isInteger(pageNum) || pageNum < 1) {
    throw createHttpError(400, 'El parámetro "page" debe ser un entero >= 1.');
  }
  if (!Number.isInteger(limitNum) || limitNum < 1) {
    throw createHttpError(400, 'El parámetro "limit" debe ser un entero >= 1.');
  }

  const isUser = Boolean((user && resolveRoleName(user) === 'Usuario') || !user);
  const result = await ProductModel.findAll({
    category,
    search,
    minPrice,
    maxPrice,
    orderBy: order_by,
    orderDir: order_dir,
    page: pageNum,
    limit: limitNum,
    is_user: isUser,
  });

  return {
    data: result.data.map(buildProductResponse),
    total: result.total,
    page: result.page,
    limit: result.limit,
    totalPages: Math.ceil(result.total / result.limit),
  };
}

export async function getCategories() {
  const categories = await ProductModel.findCategories();
  return { categories };
}

export async function getProductById(id, user) {
  const productId = validateProductId(id);
  const product = await ProductModel.findById(productId);
  if (!product) {
    throw createHttpError(404, `No se encontró el producto con ID "${productId}".`);
  }

  if (((user && resolveRoleName(user) === 'Usuario') || !user) && !product.public) {
    throw createHttpError(403, 'No tienes permisos para acceder a este producto.');
  }

  return buildProductResponse(product);
}

export async function createProduct(body) {
  validateProductBody(body);
  const data = sanitizeProductData(body);

  const existing = await ProductModel.findByCodeIncludingDeleted(data.code);
  if (existing) {
    throw createHttpError(409, `Ya existe un producto con el código "${data.code}".`);
  }

  const product = await ProductModel.create(data);
  return buildProductResponse(product);
}

export async function updateProduct(id, body) {
  const productId = validateProductId(id);
  validateProductBody(body, { isUpdate: true });
  const data = sanitizeProductData(body, { isUpdate: true });

  const existingProduct = await ProductModel.findById(productId);
  if (!existingProduct) {
    throw createHttpError(404, `No se encontró el producto con ID "${productId}".`);
  }

  // Si el body cambia el code, verificar que el nuevo code no esté en uso.
  if (data.code && data.code !== existingProduct.code) {
    const conflict = await ProductModel.findByCodeIncludingDeleted(data.code);
    if (conflict) {
      throw createHttpError(409, `Ya existe un producto con el código "${data.code}".`);
    }
  }

  const updated = await ProductModel.updateById(productId, data);
  if (!updated) {
    throw createHttpError(404, `No se encontró el producto con ID "${productId}".`);
  }

  return buildProductResponse(updated);
}

export async function deleteProduct(id) {
  const productId = validateProductId(id);
  const deleted = await ProductModel.softDeleteById(productId);
  if (!deleted) {
    throw createHttpError(404, `No se encontró el producto con ID "${productId}".`);
  }

  return { message: `Producto con ID "${productId}" eliminado correctamente.` };
}
