import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import {
  ASSEMBLY_TRANSPORT,
  AssemblyApi,
  transportFromConfig,
} from './assembly-api.js';
import { BaseStep } from './steps/base.step.js';
import {
  BillDetailsStep,
  CommitteeBillDetailsStep,
} from './steps/bill-details.step.js';
import { CommitteesStep } from './steps/committees.step.js';
import { FinalizeStep } from './steps/finalize.step.js';
import { LinksStep } from './steps/links.step.js';
import { PhotosStep } from './steps/photos.step.js';
import { RollCallsStep } from './steps/roll-calls.step.js';
import { VotesStep } from './steps/votes.step.js';

export const INGEST_STEPS = [
  BaseStep,
  RollCallsStep,
  VotesStep,
  BillDetailsStep,
  CommitteesStep,
  CommitteeBillDetailsStep,
  LinksStep,
  FinalizeStep,
  PhotosStep,
];

/**
 * 열린국회정보 수집 단계(@JobStep). worker가 가져와 ingest·finalize·photos 큐에서 실행한다.
 * 기존 앱의 `npm run ingest -- <단계>`와 같은 일을 하고, 같은 입력이면 같은 DB가 된다(tools/ingest-parity로 확인).
 */
@Module({
  providers: [
    {
      provide: ASSEMBLY_TRANSPORT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        transportFromConfig(config),
    },
    AssemblyApi,
    ...INGEST_STEPS,
  ],
  exports: [AssemblyApi],
})
export class IngestModule {}
