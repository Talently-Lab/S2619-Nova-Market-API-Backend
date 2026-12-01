import { randomUUID } from 'node:crypto';
import { AppDataSource } from '../config/database.js';
import { Product, ProductStockStatus } from '../entities/Product.js';

const productRepository = AppDataSource.getRepository(Product);
const OUT_OF_STOCK_THRESHOLD = 0;
const LOW_STOCK_MAXIMUM = 4;

function defineStockStatus(stock) {
  if (!Number.isInteger(stock) || stock < OUT_OF_STOCK_THRESHOLD) {
    throw new TypeError('El stock debe ser un entero no negativo.');
  }

  if (stock === OUT_OF_STOCK_THRESHOLD) return ProductStockStatus.OUT_OF_STOCK;
  if (stock <= LOW_STOCK_MAXIMUM) return ProductStockStatus.LOW_STOCK;
  return ProductStockStatus.NORMAL;
}

export function ProductModelFactory(repo) {
  const model = {
    /**
     * Listar productos activos y no eliminados con filtros opcionales.
     * Todos los parámetros son opcionales.
     * @param {object} opts
     * @param {string}  [opts.category]   - filtra por category_name (case-insensitive)
     * @param {string}  [opts.search]     - búsqueda parcial en name
     * @param {number}  [opts.minPrice]
     * @param {number}  [opts.maxPrice]
     * @param {string}  [opts.orderBy]    - campo: 'price' | 'name' | 'createdAt' (default)
     * @param {string}  [opts.orderDir]   - 'ASC' | 'DESC' (default ASC)
     * @param {number}  [opts.page]       - 1-based (default 1)
     * @param {number}  [opts.limit]      - items por página (default 20, max 100)
     * @returns {{ data: Product[], total: number, page: number, limit: number }}
     */
    findAll: async ({
      category,
      search,
      minPrice,
      maxPrice,
      orderBy = 'createdAt',
      orderDir = 'ASC',
      page = 1,
      limit = 20,
      is_user = false,
    } = {}) => {
      const safePage = Math.max(1, Math.floor(page));
      const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
      const skip = (safePage - 1) * safeLimit;

      const ALLOWED_ORDER_FIELDS = { price: 'price', name: 'name', createdAt: 'createdAt' };
      const safeOrderBy = ALLOWED_ORDER_FIELDS[orderBy] ?? 'createdAt';
      const safeOrderDir = orderDir?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

      const qb = repo.createQueryBuilder('p')
        .where('p.is_active = :active', { active: true })
        .andWhere('p.deleted_at IS NULL');

      if (is_user) {
        qb.andWhere('p.public = :isPublic', { isPublic: true });
      }

      if (category) {
        // Compara sin tildes y sin mayúsculas en ambos lados usando translate() de
        // PostgreSQL (disponible sin extensiones). Esto hace que "perifericos"
        // encuentre productos con category_name = "Periféricos".
        qb.andWhere(
          `LOWER(translate(p.category_name,
            'áéíóúàèìòùâêîôûäëïöüãõñçÁÉÍÓÚÀÈÌÒÙÂÊÎÔÛÄËÏÖÜÃÕÑÇ',
            'aeiouaeiouaeiouaeiouaonçAEIOUAEIOUAEIOUAEIOUAONC'
          )) = LOWER(translate(:category,
            'áéíóúàèìòùâêîôûäëïöüãõñçÁÉÍÓÚÀÈÌÒÙÂÊÎÔÛÄËÏÖÜÃÕÑÇ',
            'aeiouaeiouaeiouaeiouaonçAEIOUAEIOUAEIOUAEIOUAONC'
          ))`,
          { category },
        );
      }
      if (search) {
        qb.andWhere('p.name ILIKE :search', { search: `%${search}%` });
      }
      if (minPrice !== undefined) {
        qb.andWhere('p.price >= :minPrice', { minPrice });
      }
      if (maxPrice !== undefined) {
        qb.andWhere('p.price <= :maxPrice', { maxPrice });
      }

      qb.orderBy(`p.${safeOrderBy}`, safeOrderDir)
        .skip(skip)
        .take(safeLimit);

      const [data, total] = await qb.getManyAndCount();
      return { data, total, page: safePage, limit: safeLimit };
    },

    /** Busca por ID; devuelve null si no existe o está soft-deleted. */
    findById: async (id) => {
      return repo.createQueryBuilder('p')
        .where('p.id = :id', { id })
        .andWhere('p.deleted_at IS NULL')
        .getOne();
    },

    /** Lista valores distintos de category_name (no nulos, productos activos y no eliminados).
     *  Normaliza tildes y mayúsculas para evitar duplicados como "Periféricos" / "perifericos".
     *  Devuelve la primera forma encontrada (con tildes y capitalización original) por grupo.
     */
    findCategories: async () => {
      const rows = await repo.createQueryBuilder('p')
        .select('p.category_name', 'category_name')
        .where('p.is_active = :active', { active: true })
        .andWhere('p.deleted_at IS NULL')
        .andWhere('p.category_name IS NOT NULL')
        .orderBy('p.category_name', 'ASC')
        .getRawMany();

      // Normaliza una cadena eliminando tildes y pasando a minúsculas
      const normalize = (str) =>
        str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

      // Deduplicar por clave normalizada, conservando el primer valor original encontrado
      const seen = new Map();
      for (const row of rows) {
        const key = normalize(row.category_name);
        if (!seen.has(key)) {
          seen.set(key, row.category_name);
        }
      }

      return [...seen.values()].sort((a, b) => a.localeCompare(b, 'es'));
    },

    /** Crea un producto nuevo y lo devuelve. */
    create: async (data) => {
      const productData = {
        ...data,
        stock_status: defineStockStatus(data.stock ?? 0),
      };

      if (productData.code === undefined) {
        const temporaryCode = `__pending_${randomUUID()}`;
        return repo.manager.transaction(async (manager) => {
          const entity = manager.create(Product, {
            ...productData,
            code: temporaryCode,
          });
          const product = await manager.save(Product, entity);
          product.code = `PROD${product.id}`;
          return manager.save(Product, product);
        });
      }

      const entity = repo.create(productData);
      return repo.save(entity);
    },

    /** Actualiza los campos indicados. Devuelve el producto actualizado o null si no existe. */
    updateById: async (id, data) => {
      const product = await repo.createQueryBuilder('p')
        .where('p.id = :id', { id })
        .andWhere('p.deleted_at IS NULL')
        .getOne();

      if (!product) return null;

      const productData = {
        ...data,
        stock_status: defineStockStatus(data.stock ?? product.stock),
      };
      Object.assign(product, productData);
      return repo.save(product);
    },

    /** Recalcula y persiste el estado de stock del producto identificado por ID. */
    checkStockStatusById: async (id) => {
      const product = await model.findById(id);
      if (!product) return null;

      return model.updateById(id, {
        stock_status: defineStockStatus(product.stock),
      });
    },

    /** Soft delete: pone deleted_at a ahora. Devuelve el producto o null. */
    softDeleteById: async (id) => {
      const product = await repo.createQueryBuilder('p')
        .where('p.id = :id', { id })
        .andWhere('p.deleted_at IS NULL')
        .getOne();

      if (!product) return null;

      product.is_active = false;
      await repo.save(product);
      await repo.softDelete({ id: product.id });
      return product;
    },
  };

  return model;
}

export const ProductModel = ProductModelFactory(productRepository);
