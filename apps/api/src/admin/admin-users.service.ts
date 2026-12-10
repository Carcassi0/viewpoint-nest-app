import { ConflictException, Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AdminUser, type AdminRole } from '../database/entities/index.js';
import type { AdminPrincipal } from './admin-principal.js';

const normalize = (email: string) =>
  email.trim().normalize('NFC').toLowerCase();
const toPrincipal = (u: AdminUser): AdminPrincipal => ({
  id: u.id,
  email: u.email,
  roles: [...u.roles],
});

/** 관리자 계정. 해시는 이 클래스 밖으로 나가지 않는다 */
@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(AdminUser) private readonly users: Repository<AdminUser>,
    private readonly hasher: PasswordHasher,
  ) {}

  /** 토큰마다 다시 읽는다: 비활성화·권한 변경이 바로 반영된다 */
  async findActive(id: string): Promise<AdminPrincipal | null> {
    const u = await this.users.findOneBy({ id, disabled: false });
    return u ? toPrincipal(u) : null;
  }

  /** 이메일·비밀번호가 맞으면 관리자, 아니면 null. 없는 이메일도 같은 시간이 걸린다 */
  async verify(
    email: string,
    password: string,
  ): Promise<AdminPrincipal | null> {
    const u = await this.users.findOneBy({ email: normalize(email) });
    const ok = await this.hasher.verify(password, u?.passwordHash);
    if (!ok || !u || u.disabled) return null;
    const patch: Partial<AdminUser> = { lastSignInAt: new Date() };
    if (this.hasher.needsRehash(u.passwordHash)) {
      patch.passwordHash = await this.hasher.hash(password);
    }
    await this.users.update({ id: u.id }, patch);
    return toPrincipal(u);
  }

  async create(
    email: string,
    password: string,
    roles: AdminRole[],
  ): Promise<AdminPrincipal> {
    const normalized = normalize(email);
    if (await this.users.existsBy({ email: normalized })) {
      throw new ConflictException(`이미 있는 관리자예요: ${normalized}`);
    }
    const u = await this.users.save(
      this.users.create({
        email: normalized,
        passwordHash: await this.hasher.hash(password),
        roles,
      }),
    );
    return toPrincipal(u);
  }

  async setPassword(
    email: string,
    password: string,
    roles?: AdminRole[],
  ): Promise<void> {
    const res = await this.users.update(
      { email: normalize(email) },
      {
        passwordHash: await this.hasher.hash(password),
        ...(roles && { roles }),
        disabled: false,
      },
    );
    if (!res.affected) throw new ConflictException(`없는 관리자예요: ${email}`);
  }
}
