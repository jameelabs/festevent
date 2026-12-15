import type { Env, RequestMetrics, D1DatabaseConnection } from '../types';

type WorkerEnv = Omit<Env, 'DB'> & { DB: D1Database };

const wrappedStatements = new WeakMap<
  D1PreparedStatement,
  { statement: D1PreparedStatement; target: D1Database | D1DatabaseSession }
>();

function recordMeta(result: unknown, metrics: RequestMetrics): void {
  if (!result || typeof result !== 'object' || !('meta' in result)) return;
  const meta = result.meta;
  if (meta && typeof meta === 'object') {
    if ('served_by_region' in meta) {
      const region = meta.served_by_region;
      metrics.servedByRegion = typeof region === 'string' ? region : null;
    }
    if ('bookmark' in meta) {
      const bookmark = meta.bookmark;
      metrics.bookmark = typeof bookmark === 'string' ? bookmark : null;
    }
  }
}

function instrumentStatement(
  statement: D1PreparedStatement,
  database: D1Database | D1DatabaseSession,
  metrics: RequestMetrics,
): D1PreparedStatement {
  const wrapped = new Proxy(statement, {
    get(stmt, property) {
      const value = Reflect.get(stmt, property, stmt);
      if (property === 'bind' && typeof value === 'function') {
        return (...values: unknown[]) =>
          instrumentStatement(Reflect.apply(value, stmt, values) as D1PreparedStatement, database, metrics);
      }
      if (['all', 'first', 'raw', 'run'].includes(String(property)) && typeof value === 'function') {
        return async (...args: unknown[]) => {
          metrics.queryCount += 1;
          const startedAt = performance.now();
          try {
            const result: unknown = await Reflect.apply(value, stmt, args);
            recordMeta(result, metrics);
            return result;
          } finally {
            metrics.d1Ms += performance.now() - startedAt;
          }
        };
      }
      return typeof value === 'function' ? value.bind(stmt) : value;
    },
  });
  wrappedStatements.set(wrapped, { statement, target: database });
  return wrapped;
}

function isReadQuery(sql: string): boolean {
  const withoutLeadingComments = sql.replace(/^(?:\s|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*/g, '');
  if (/^(?:SELECT|EXPLAIN)\b/i.test(withoutLeadingComments)) return true;
  if (!/^WITH\b/i.test(withoutLeadingComments)) return false;

  let depth = 0;
  for (let index = 0; index < withoutLeadingComments.length; index += 1) {
    const char = withoutLeadingComments[index];
    const next = withoutLeadingComments[index + 1];
    if (char === '-' && next === '-') {
      index = withoutLeadingComments.indexOf('\n', index + 2);
      if (index < 0) return false;
      continue;
    }
    if (char === '/' && next === '*') {
      const end = withoutLeadingComments.indexOf('*/', index + 2);
      if (end < 0) return false;
      index = end + 1;
      continue;
    }
    if (char === "'" || char === '"' || char === '`' || char === '[') {
      const closing = char === '[' ? ']' : char;
      for (index += 1; index < withoutLeadingComments.length; index += 1) {
        if (withoutLeadingComments[index] === closing) {
          if (withoutLeadingComments[index + 1] === closing && closing !== ']') {
            index += 1;
            continue;
          }
          break;
        }
      }
      continue;
    }
    if (char === '(') {
      depth += 1;
      continue;
    }
    if (char === ')') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth !== 0 || !/[A-Za-z_]/.test(char)) continue;

    let end = index + 1;
    while (end < withoutLeadingComments.length && /[A-Za-z0-9_$]/.test(withoutLeadingComments[end])) {
      end += 1;
    }
    const keyword = withoutLeadingComments.slice(index, end).toUpperCase();
    if (keyword === 'SELECT') return true;
    if (['INSERT', 'UPDATE', 'DELETE', 'REPLACE'].includes(keyword)) return false;
    index = end - 1;
  }
  return false;
}

export function getDb(request: Request, env: WorkerEnv): D1DatabaseSession {
  const bookmark = request.headers.get('x-d1-bookmark') ?? 'first-unconstrained';
  return env.DB.withSession(bookmark);
}

export function createRequestDb(
  request: Request,
  env: WorkerEnv,
  metrics: RequestMetrics,
): { db: D1DatabaseConnection; session: D1DatabaseSession } {
  const session = getDb(request, env);
  const db: D1DatabaseConnection = {
    prepare(sql) {
      const target = isReadQuery(sql) ? session : env.DB;
      return instrumentStatement(target.prepare(sql), target, metrics);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const startedAt = performance.now();
      const sources = statements.map((statement) => wrappedStatements.get(statement));
      const target = sources[0]?.target ?? env.DB;
      if (sources.some((source) => source && source.target !== target)) {
        throw new Error('D1 batch statements must use the same database connection.');
      }
      const rawStatements = statements.map((statement, index) => sources[index]?.statement ?? statement);
      metrics.queryCount += rawStatements.length;
      try {
        const results = await target.batch<T>(rawStatements);
        for (const result of results) recordMeta(result, metrics);
        return results;
      } finally {
        metrics.d1Ms += performance.now() - startedAt;
      }
    },
  };
  return { db, session };
}
