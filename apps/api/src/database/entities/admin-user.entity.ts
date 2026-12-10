import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

export const ADMIN_ROLES = ['admin', 'operator', 'editor'] as const;
/**
 * admin: 전부 · operator: 파이프라인·작업 실행과 재시도 · editor: 브리핑 수정·공개
 */
export type AdminRole = (typeof ADMIN_ROLES)[number];

@Entity('admin_users')
@Unique('admin_users_email_unique', ['email'])
export class AdminUser {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'admin_users_pkey',
  })
  id: string;

  /** 소문자로 저장한다 */
  @Column({ type: 'text' })
  email: string;

  /** scrypt 해시 (@nestjs/authentication PasswordHasher) */
  @Column({ type: 'text' })
  passwordHash: string;

  @Column({
    type: 'enum',
    enum: ADMIN_ROLES,
    enumName: 'admin_role',
    array: true,
  })
  roles: AdminRole[];

  @Column({ type: 'boolean', default: false })
  disabled: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lastSignInAt: Date | null;
}
