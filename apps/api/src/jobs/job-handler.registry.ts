import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { type JobHandler, JobStep } from './job-step.js';
import { queueOf } from './jobs.constants.js';

/** @JobStep 처리기 목록. 같은 단계를 두 처리기가 맡으면 시작할 때 멈춘다 */
@Injectable()
export class JobHandlerRegistry implements OnModuleInit {
  private readonly logger = new Logger(JobHandlerRegistry.name);
  private readonly handlers = new Map<string, JobHandler>();

  constructor(private readonly discovery: DiscoveryService) {}

  onModuleInit() {
    for (const wrapper of this.discovery.getProviders({
      metadataKey: JobStep.KEY,
    })) {
      const step = this.discovery.getMetadataByDecorator(JobStep, wrapper);
      const instance = wrapper.instance as JobHandler | undefined;
      if (!step || !instance) continue;
      queueOf(step); // 큐 이름으로 시작하는지 확인
      if (typeof instance.run !== 'function') {
        throw new Error(
          `${wrapper.name}에 run()이 없어요 (@JobStep('${step}'))`,
        );
      }
      if (this.handlers.has(step)) {
        throw new Error(`단계 ${step}를 맡은 처리기가 둘이에요`);
      }
      this.handlers.set(step, instance);
    }
    if (this.handlers.size) {
      this.logger.log(`처리기: ${[...this.handlers.keys()].join(', ')}`);
    }
  }

  get(step: string): JobHandler | undefined {
    return this.handlers.get(step);
  }

  steps(): string[] {
    return [...this.handlers.keys()];
  }
}
