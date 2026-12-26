import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';
// Cùng chuỗi kết nối với migrate và seed.
import { databaseUrl } from '../db/config.mjs';

export type Queryable = Pick<pg.PoolClient, 'query'>;

@Injectable()
export class Db implements OnModuleDestroy {
  readonly pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });

  constructor() {
    // Kết nối rảnh bị đứt (PostgreSQL khởi động lại) không được làm sập server.
    this.pool.on('error', (e) => console.error('Mất kết nối cơ sở dữ liệu:', e.message));
  }

  async query<T extends pg.QueryResultRow = any>(text: string, values?: unknown[]): Promise<T[]> {
    return (await this.pool.query<T>(text, values)).rows;
  }

  async transaction<T>(work: (client: Queryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    let broken = false;
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      // Mất kết nối thì ROLLBACK cũng lỗi: bỏ kết nối đó khỏi nhóm dùng chung, vẫn báo lỗi gốc.
      broken = await client.query('ROLLBACK').then(() => false, () => true);
      throw e;
    } finally {
      client.release(broken);
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}

export async function audit(db: Queryable, entry: { actorId?: string; action: string; detail?: string; patientId?: string; targetType?: string; targetId?: string; before?: unknown; after?: unknown }) {
  await db.query(
    'INSERT INTO audit_log (actor_id, action, patient_id, target_type, target_id, before, after, detail) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
    [entry.actorId, entry.action, entry.patientId, entry.targetType, entry.targetId, entry.before && JSON.stringify(entry.before), entry.after && JSON.stringify(entry.after), entry.detail],
  );
}
