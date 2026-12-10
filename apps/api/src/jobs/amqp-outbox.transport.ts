import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { Injectable } from '@nestjs/common';
import {
  NonRetryableMessageError,
  OutboxTransport,
  type OutboxEnvelope,
  type OutboxMessage,
} from '@nestjs/outbox';
import { parseTopic } from './jobs.constants.js';

/**
 * outbox 릴레이가 메시지를 RabbitMQ에 넘기는 통로.
 * topic `<exchange>:<라우팅 키>`로 발행하고, 확인 채널(publisher confirm)의 ack를 받아야 끝난다.
 * 실패하거나 시간 안에 ack가 없으면 릴레이가 백오프로 다시 시도한다(같은 id라 소비자가 중복을 거른다).
 */
@Injectable()
export class AmqpOutboxTransport extends OutboxTransport {
  constructor(private readonly amqp: AmqpConnection) {
    super();
  }

  async publish(
    message: OutboxMessage,
    { signal }: { signal: AbortSignal },
  ): Promise<void> {
    let target: ReturnType<typeof parseTopic>;
    try {
      target = parseTopic(message.topic);
    } catch (e) {
      // 형식이 틀린 topic은 다시 보내도 틀린다
      throw new NonRetryableMessageError((e as Error).message);
    }
    const envelope: OutboxEnvelope = {
      id: message.id,
      topic: message.topic,
      key: message.key,
      headers: message.headers,
      createdAt: message.createdAt,
      payload: message.payload,
    };
    signal.throwIfAborted();
    await this.amqp.managedChannel.publish(
      target.exchange,
      target.routingKey,
      Buffer.from(JSON.stringify(envelope)),
      {
        messageId: message.id,
        contentType: 'application/json',
        persistent: true,
        timestamp: Math.floor(message.createdAt / 1000),
        headers: message.headers,
        // 릴레이의 publishTimeout보다 짧게: 연결이 끊겨 쌓인 발행은 버리고 다음 시도에 맡긴다
        timeout: 5_000,
      },
    );
  }
}
