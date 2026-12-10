import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { NoCache } from '../common/http-cache.interceptor.js';

@ApiTags('health')
@NoCache()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly indicator: HealthIndicatorService,
    private readonly amqp: AmqpConnection,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('database'),
      () => {
        const rabbitmq = this.indicator.check('rabbitmq');
        return this.amqp.managedConnection.isConnected()
          ? rabbitmq.up()
          : rabbitmq.down({ message: '연결되지 않았어요' });
      },
    ]);
  }
}
