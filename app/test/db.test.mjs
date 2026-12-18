import test from 'node:test';
import assert from 'node:assert/strict';
import { Postgres, InventoryRepository, ProductRepository } from '../src/db.mjs';
import { PersistenceError, ConflictError, NotFoundError } from '../src/errors.mjs';

test('Postgres interpreta el documento JSON completo aunque contenga saltos de línea', async () => {
  const pg = new Postgres();
  pg.exec = async () => ({ stdout: '{"products": [{"product_id":1},\n {"product_id":2}],\n "orders": []}\n', stderr: '', code: 0 });
  assert.deepEqual(await pg.json('SELECT json_build_object(...)'), {
    products: [{ product_id: 1 }, { product_id: 2 }], orders: []
  });
});

test('Repositorio conserva el resultado transaccional confirmado', async () => {
  const repository = new InventoryRepository({
    exec: async () => ({ stdout: '{"orderId": 1,\n "quantity": 2,\n "sourceRemaining": 8}', stderr: '', code: 0 })
  });
  assert.deepEqual(await repository.move({ product: 1, source: 1, destination: 2, quantity: 2, actor: 'Prueba' }), {
    orderId: 1, quantity: 2, sourceRemaining: 8, transaction: 'COMMIT'
  });
});

test('Un ROLLBACK se traduce al conflicto de negocio informado por PostgreSQL', async () => {
  const repository = new InventoryRepository({
    exec: async () => ({
      stdout: '{"transaction":"ROLLBACK"}',
      stderr: 'ERROR:  P0001: Stock insuficiente\nCONTEXT:  función PL/pgSQL move_stock',
      code: 0
    })
  });
  await assert.rejects(() => repository.move({ product: 1, source: 1, destination: 2, quantity: 99, actor: 'Prueba' }), (error) => {
    assert.ok(error instanceof ConflictError);
    assert.equal(error.statusCode, 409);
    assert.equal(error.code, 'STOCK_CONFLICT');
    assert.equal(error.transaction, 'ROLLBACK');
    return true;
  });
});

test('La caída del motor se traduce a 503 y nunca a un error genérico', async () => {
  const repository = new InventoryRepository({
    exec: async () => ({ stdout: '', stderr: 'psql: error: no se pudo conectar con el servidor: Connection refused', code: 2 })
  });
  await assert.rejects(() => repository.move({ product: 1, source: 1, destination: 2, quantity: 1, actor: 'Prueba' }), (error) => {
    assert.ok(error instanceof PersistenceError);
    assert.equal(error.statusCode, 503);
    assert.equal(error.code, 'DATABASE_UNAVAILABLE');
    return true;
  });
});

test('Actualizar un producto inexistente produce 404 y no un error de persistencia', async () => {
  const pg = new Postgres();
  pg.exec = async () => ({ stdout: 'null', stderr: '', code: 0 });
  const products = new ProductRepository(pg);
  await assert.rejects(() => products.update(9999, 'Nombre', 'SKU-9999'), (error) => {
    assert.ok(error instanceof NotFoundError);
    assert.equal(error.statusCode, 404);
    return true;
  });
});
