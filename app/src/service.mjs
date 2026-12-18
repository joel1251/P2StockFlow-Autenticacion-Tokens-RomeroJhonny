// Capa de negocio: coordina la dependencia externa y la transacción.
// La autorización del transportista ocurre ANTES de abrir la transacción para
// no mantener bloqueos en PostgreSQL mientras se espera a un tercero.
import { logInfo } from './logger.mjs';

export class MovementService {
  constructor({ repository, bus, breaker, transport }) {
    this.repository = repository; this.bus = bus; this.breaker = breaker; this.transport = transport;
  }

  async execute(request) {
    const authorization = await this.breaker.execute(() => this.transport.authorize({
      product: request.product, source: request.source, destination: request.destination, quantity: request.quantity
    }));

    const movement = await this.repository.move(request);

    const event = { ...movement, ...request, ticket: authorization.ticket };
    this.bus.publish(event);
    logInfo('movimiento.confirmado', {
      product: request.product, source: request.source, destination: request.destination,
      quantity: request.quantity, actor: request.actor, transaction: movement.transaction, ticket: authorization.ticket
    });
    return event;
  }
}
