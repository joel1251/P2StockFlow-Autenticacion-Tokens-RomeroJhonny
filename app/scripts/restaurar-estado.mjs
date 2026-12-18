// Restaura las condiciones iniciales del laboratorio sin borrar la base:
// vuelve a cargar el inventario y las bodegas de origen, elimina los productos
// creados durante las pruebas y deja la dependencia externa en modo normal.
import { execFileSync } from 'node:child_process';

const PSQL = process.env.PSQL || 'psql';
const TRANSPORT = process.env.TRANSPORT_URL || 'http://127.0.0.1:4301';

const INICIAL = [
  [1, 1, 10], [1, 2, 2], [1, 3, 0],
  [2, 1, 1], [2, 2, 0], [2, 3, 0],
  [3, 1, 8], [3, 2, 3], [3, 3, 1]
];

function sql(query) {
  return execFileSync(PSQL, ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', query],
    { env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, encoding: 'utf8' }).trim();
}

const valores = INICIAL.map(([p, w, q]) => `(${p},${w},${q})`).join(',');
sql('DELETE FROM orders;');
sql('DELETE FROM inventory WHERE product_id > 3;');
sql('DELETE FROM products WHERE product_id > 3;');
sql(`UPDATE inventory i SET quantity_in_stock = v.q FROM (VALUES ${valores}) AS v(p,w,q) WHERE i.product_id = v.p AND i.warehouse_id = v.w;`);
sql('UPDATE products SET is_active = true WHERE product_id <= 3;');
sql("SELECT setval(pg_get_serial_sequence('products','product_id'), 3, true);");

try {
  await fetch(`${TRANSPORT}/recover`, { method: 'POST' });
} catch {
  console.log('El servicio de transporte no está en ejecución; no era necesario restablecerlo.');
}

console.log(sql("SELECT product_id||':'||warehouse_id||'='||quantity_in_stock FROM inventory ORDER BY product_id,warehouse_id;"));
console.log(`pedidos = ${sql('SELECT count(*) FROM orders;')} · productos = ${sql('SELECT count(*) FROM products;')}`);
console.log('Condiciones iniciales restauradas.');
